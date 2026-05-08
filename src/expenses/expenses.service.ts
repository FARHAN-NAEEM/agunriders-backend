import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentMethod, Prisma, Role, SettlementSource, SettlementStatus, SplitType } from '@prisma/client';
import { fromCents, splitCents, sumCents, toCents } from '../common/utils/money';
import { ToursService } from '../tours/tours.service';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { ExpenseMemberDto } from './dto/expense-member.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly toursService: ToursService,
  ) {}

  async create(tourId: string, dto: CreateExpenseDto) {
    await this.toursService.ensureEditableTour(tourId);
    await this.ensureAdminPayer(dto.paidById);
    await this.toursService.ensureTourMembers(
      tourId,
      dto.members.map((member) => member.userId),
    );

    const amountCents = toCents(dto.amount);
    const shares = this.resolveShares(amountCents, dto.splitType ?? SplitType.EQUAL, dto.members);

    return this.prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          tourId,
          title: dto.title,
          amount: fromCents(amountCents),
          paidById: dto.paidById,
          category: dto.category,
          splitType: dto.splitType ?? SplitType.EQUAL,
          expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : undefined,
          description: dto.description,
          members: {
            create: shares.map((share) => ({
              userId: share.userId,
              shareAmount: fromCents(share.shareCents),
            })),
          },
        },
        include: this.expenseInclude(),
      });

      await this.replaceExpenseSettlements(tx, expense);

      return expense;
    });
  }

  list(tourId: string) {
    return this.prisma.expense.findMany({
      where: { tourId },
      include: this.expenseInclude(),
      orderBy: { expenseDate: 'desc' },
    });
  }

  async findOne(id: string) {
    const expense = await this.prisma.expense.findUnique({
      where: { id },
      include: this.expenseInclude(),
    });

    if (!expense) {
      throw new NotFoundException('খরচ পাওয়া যায়নি');
    }

    return expense;
  }

  async update(id: string, dto: UpdateExpenseDto) {
    const expense = await this.findOne(id);
    await this.toursService.ensureEditableTour(expense.tourId);

    if (dto.paidById) {
      await this.ensureAdminPayer(dto.paidById);
    }

    const amountCents = toCents(dto.amount ?? Number(expense.amount));
    const splitType = dto.splitType ?? expense.splitType;
    const shares = dto.members
      ? this.resolveShares(amountCents, splitType, dto.members)
      : undefined;

    if (dto.members) {
      await this.toursService.ensureTourMembers(
        expense.tourId,
        dto.members.map((member) => member.userId),
      );
    }

    return this.prisma.$transaction(async (tx) => {
      if (shares) {
        await tx.expenseMember.deleteMany({ where: { expenseId: id } });
      }

      const updatedExpense = await tx.expense.update({
        where: { id },
        data: {
          title: dto.title,
          amount: dto.amount !== undefined ? fromCents(amountCents) : undefined,
          paidById: dto.paidById,
          category: dto.category,
          splitType,
          expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : undefined,
          description: dto.description,
          members: shares
            ? {
                create: shares.map((share) => ({
                  userId: share.userId,
                  shareAmount: fromCents(share.shareCents),
                })),
              }
            : undefined,
        },
        include: this.expenseInclude(),
      });

      await this.replaceExpenseSettlements(tx, updatedExpense);

      return updatedExpense;
    });
  }

  async remove(id: string) {
    const expense = await this.findOne(id);
    await this.toursService.ensureEditableTour(expense.tourId);

    await this.prisma.$transaction(async (tx) => {
      await tx.settlement.deleteMany({
        where: {
          expenseId: id,
          source: SettlementSource.EXPENSE,
        },
      });
      await tx.expense.delete({ where: { id } });
    });

    return { message: 'Expense deleted' };
  }

  private async replaceExpenseSettlements(
    tx: Prisma.TransactionClient,
    expense: {
      id: string;
      tourId: string;
      title: string;
      category: string;
      paidById: string;
      members: Array<{ userId: string; shareAmount: Prisma.Decimal | string | number }>;
    },
  ) {
    await tx.settlement.deleteMany({
      where: {
        expenseId: expense.id,
        source: SettlementSource.EXPENSE,
      },
    });

    const settlements = expense.members
      .map((member) => ({
        userId: member.userId,
        shareCents: toCents(String(member.shareAmount)),
      }))
      .filter((member) => member.userId !== expense.paidById && member.shareCents > 0)
      .map((member) => ({
        tourId: expense.tourId,
        paidById: member.userId,
        receivedById: expense.paidById,
        amount: fromCents(member.shareCents),
        paymentMethod: PaymentMethod.CASH,
        status: SettlementStatus.PENDING,
        source: SettlementSource.EXPENSE,
        expenseId: expense.id,
        note: `খরচ: ${expense.title} (${expense.category})`,
      }));

    if (settlements.length) {
      await tx.settlement.createMany({ data: settlements });
    }
  }

  private resolveShares(amountCents: number, splitType: SplitType, members: ExpenseMemberDto[]) {
    if (splitType === SplitType.EQUAL) {
      return splitCents(
        amountCents,
        members.map((member) => member.userId),
      );
    }

    if (splitType === SplitType.CUSTOM) {
      const totalShareCents = sumCents(
        members.map((member) => {
          if (member.shareAmount === undefined) {
            throw new BadRequestException('কাস্টম স্প্লিটে প্রত্যেক মেম্বারের শেয়ার দিতে হবে');
          }

          return member.shareAmount;
        }),
      );

      if (totalShareCents !== amountCents) {
        throw new BadRequestException('কাস্টম স্প্লিটের মোট শেয়ার খরচের সমান হতে হবে');
      }

      return members.map((member) => ({
        userId: member.userId,
        shareCents: toCents(member.shareAmount!),
      }));
    }

    const totalPercent = members.reduce((total, member) => total + (member.shareAmount ?? 0), 0);

    if (Math.round(totalPercent * 100) !== 10000) {
      throw new BadRequestException('পার্সেন্টেজ স্প্লিটের মোট ১০০ হতে হবে');
    }

    let allocated = 0;
    const shares = members.map((member, index) => {
      const shareCents =
        index === members.length - 1
          ? amountCents - allocated
          : Math.round((amountCents * (member.shareAmount ?? 0)) / 100);
      allocated += shareCents;
      return { userId: member.userId, shareCents };
    });

    return shares;
  }

  private async ensureAdminPayer(userId: string) {
    const admin = await this.prisma.user.findFirst({
      where: {
        id: userId,
        role: Role.ADMIN,
        deletedAt: null,
      },
    });

    if (!admin) {
      throw new BadRequestException('পেমেন্টকারী হিসেবে শুধু অ্যাডমিন নির্বাচন করা যাবে');
    }
  }

  private expenseInclude(): Prisma.ExpenseInclude {
    return {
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
