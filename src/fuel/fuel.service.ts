import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentMethod, Prisma, SettlementSource, SettlementStatus } from '@prisma/client';
import { fromCents, splitCents, sumCents, toCents } from '../common/utils/money';
import { PrismaService } from '../prisma/prisma.service';
import { ToursService } from '../tours/tours.service';
import { CreateFuelExpenseDto } from './dto/create-fuel-expense.dto';
import { FuelMemberDto } from './dto/fuel-member.dto';
import { UpdateFuelExpenseDto } from './dto/update-fuel-expense.dto';

@Injectable()
export class FuelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly toursService: ToursService,
  ) {}

  async create(tourId: string, dto: CreateFuelExpenseDto) {
    await this.toursService.ensureEditableTour(tourId);
    await this.validateMembers(tourId, dto.driverId, dto.paidById, dto.members);

    const amountCents = toCents(dto.amount);
    const shares = this.resolveShares(amountCents, dto.members);

    return this.prisma.$transaction(async (tx) => {
      const fuelExpense = await tx.fuelExpense.create({
        data: {
          tourId,
          vehicleName: dto.vehicleName,
          driverId: dto.driverId,
          paidById: dto.paidById,
          amount: fromCents(amountCents),
          fuelLiters:
            dto.fuelLiters !== undefined ? fromCents(toCents(dto.fuelLiters)) : undefined,
          distance: dto.distance !== undefined ? fromCents(toCents(dto.distance)) : undefined,
          note: dto.note,
          members: {
            create: shares.map((share) => ({
              userId: share.userId,
              shareAmount: fromCents(share.shareCents),
            })),
          },
        },
        include: this.fuelInclude(),
      });

      await this.replaceFuelSettlements(tx, fuelExpense);

      return fuelExpense;
    });
  }

  list(tourId: string) {
    return this.prisma.fuelExpense.findMany({
      where: { tourId },
      include: this.fuelInclude(),
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const fuelExpense = await this.prisma.fuelExpense.findUnique({
      where: { id },
      include: this.fuelInclude(),
    });

    if (!fuelExpense) {
      throw new NotFoundException('ফুয়েল খরচ পাওয়া যায়নি');
    }

    return fuelExpense;
  }

  async update(id: string, dto: UpdateFuelExpenseDto) {
    const fuelExpense = await this.findOne(id);
    await this.toursService.ensureEditableTour(fuelExpense.tourId);

    if (dto.driverId) {
      await this.toursService.ensureTourMember(fuelExpense.tourId, dto.driverId);
    }

    if (dto.paidById) {
      await this.toursService.ensureTourMember(fuelExpense.tourId, dto.paidById);
    }

    if (dto.members) {
      await this.toursService.ensureTourMembers(
        fuelExpense.tourId,
        dto.members.map((member) => member.userId),
      );
    }

    const amountCents = toCents(dto.amount ?? Number(fuelExpense.amount));
    const shares = dto.members ? this.resolveShares(amountCents, dto.members) : undefined;

    return this.prisma.$transaction(async (tx) => {
      if (shares) {
        await tx.fuelExpenseMember.deleteMany({ where: { fuelExpenseId: id } });
      }

      const updatedFuelExpense = await tx.fuelExpense.update({
        where: { id },
        data: {
          vehicleName: dto.vehicleName,
          driverId: dto.driverId,
          paidById: dto.paidById,
          amount: dto.amount !== undefined ? fromCents(amountCents) : undefined,
          fuelLiters:
            dto.fuelLiters !== undefined ? fromCents(toCents(dto.fuelLiters)) : undefined,
          distance: dto.distance !== undefined ? fromCents(toCents(dto.distance)) : undefined,
          note: dto.note,
          members: shares
            ? {
                create: shares.map((share) => ({
                  userId: share.userId,
                  shareAmount: fromCents(share.shareCents),
                })),
              }
            : undefined,
        },
        include: this.fuelInclude(),
      });

      await this.replaceFuelSettlements(tx, updatedFuelExpense);

      return updatedFuelExpense;
    });
  }

  async remove(id: string) {
    const fuelExpense = await this.findOne(id);
    await this.toursService.ensureEditableTour(fuelExpense.tourId);

    await this.prisma.$transaction(async (tx) => {
      await tx.settlement.deleteMany({
        where: {
          fuelExpenseId: id,
          source: SettlementSource.FUEL,
        },
      });
      await tx.fuelExpense.delete({ where: { id } });
    });

    return { message: 'Fuel expense deleted' };
  }

  private async validateMembers(
    tourId: string,
    driverId: string,
    paidById: string,
    members: FuelMemberDto[],
  ) {
    await this.toursService.ensureTourMembers(tourId, [
      driverId,
      paidById,
      ...members.map((member) => member.userId),
    ]);
  }

  private resolveShares(amountCents: number, members: FuelMemberDto[]) {
    const hasCustomShare = members.some((member) => member.shareAmount !== undefined);

    if (!hasCustomShare) {
      return splitCents(
        amountCents,
        members.map((member) => member.userId),
      );
    }

    if (members.some((member) => member.shareAmount === undefined)) {
      throw new BadRequestException('কাস্টম শেয়ারে প্রত্যেক ফুয়েল মেম্বারের শেয়ার দিতে হবে');
    }

    const totalShareCents = sumCents(members.map((member) => member.shareAmount!));

    if (totalShareCents !== amountCents) {
      throw new BadRequestException('ফুয়েল মেম্বার শেয়ারের মোট ফুয়েল খরচের সমান হতে হবে');
    }

    return members.map((member) => ({
      userId: member.userId,
      shareCents: toCents(member.shareAmount!),
    }));
  }

  private async replaceFuelSettlements(
    tx: Prisma.TransactionClient,
    fuelExpense: {
      id: string;
      tourId: string;
      vehicleName: string;
      paidById: string;
      members: Array<{ userId: string; shareAmount: Prisma.Decimal | string | number }>;
    },
  ) {
    await tx.settlement.deleteMany({
      where: {
        fuelExpenseId: fuelExpense.id,
        source: SettlementSource.FUEL,
      },
    });

    const settlements = fuelExpense.members
      .map((member) => ({
        userId: member.userId,
        shareCents: toCents(String(member.shareAmount)),
      }))
      .filter((member) => member.userId !== fuelExpense.paidById && member.shareCents > 0)
      .map((member) => ({
        tourId: fuelExpense.tourId,
        paidById: member.userId,
        receivedById: fuelExpense.paidById,
        amount: fromCents(member.shareCents),
        paymentMethod: PaymentMethod.CASH,
        status: SettlementStatus.PENDING,
        source: SettlementSource.FUEL,
        fuelExpenseId: fuelExpense.id,
        note: `ফুয়েল: ${fuelExpense.vehicleName}`,
      }));

    if (settlements.length) {
      await tx.settlement.createMany({ data: settlements });
    }
  }

  private fuelInclude(): Prisma.FuelExpenseInclude {
    return {
      driver: { select: this.userSelect() },
      paidBy: { select: this.userSelect() },
      members: { include: { user: { select: this.userSelect() } } },
    };
  }

  private userSelect(): Prisma.UserSelect {
    return {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      avatarUrl: true,
    };
  }
}
