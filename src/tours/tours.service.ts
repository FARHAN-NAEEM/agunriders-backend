import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, TourStatus } from '@prisma/client';
import { fromCents, toCents } from '../common/utils/money';
import { PrismaService } from '../prisma/prisma.service';
import { AddTourMemberDto } from './dto/add-tour-member.dto';
import { CreateTourDto } from './dto/create-tour.dto';
import { UpdateTourDto } from './dto/update-tour.dto';

@Injectable()
export class ToursService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateTourDto, createdById: string) {
    return this.prisma.tour.create({
      data: {
        title: dto.title,
        startLocation: dto.startLocation,
        destination: dto.destination,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        description: dto.description,
        requirements: this.cleanRequirements(dto.requirements),
        estimatedBudget:
          dto.estimatedBudget !== undefined ? fromCents(toCents(dto.estimatedBudget)) : undefined,
        createdById,
        members: {
          create: {
            userId: createdById,
            isActive: true,
          },
        },
      },
      include: this.tourInclude(),
    });
  }

  list(userId: string, role: Role) {
    return this.prisma.tour.findMany({
      where:
        role === Role.ADMIN
          ? undefined
          : {
              members: {
                some: { userId },
              },
            },
      include: {
        createdBy: { select: this.userSelect() },
        _count: { select: { members: true, expenses: true, loans: true, fuelExpenses: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, userId: string, role: Role) {
    const tour = await this.prisma.tour.findUnique({
      where: { id },
      include: this.tourInclude(),
    });

    if (!tour) {
      throw new NotFoundException('ট্যুর পাওয়া যায়নি');
    }

    if (role !== Role.ADMIN && !tour.members.some((member) => member.userId === userId)) {
      throw new ForbiddenException('আপনি এই ট্যুরের মেম্বার নন');
    }

    return tour;
  }

  async update(id: string, dto: UpdateTourDto) {
    await this.ensureEditableTour(id);

    return this.prisma.tour.update({
      where: { id },
      data: {
        title: dto.title,
        startLocation: dto.startLocation === undefined ? undefined : dto.startLocation || null,
        destination: dto.destination,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate === undefined ? undefined : dto.endDate ? new Date(dto.endDate) : null,
        description: dto.description === undefined ? undefined : dto.description || null,
        requirements: dto.requirements === undefined ? undefined : this.cleanRequirements(dto.requirements ?? []),
        estimatedBudget:
          dto.estimatedBudget === undefined
            ? undefined
            : dto.estimatedBudget === null
              ? null
              : fromCents(toCents(dto.estimatedBudget)),
      },
      include: this.tourInclude(),
    });
  }

  async remove(id: string) {
    await this.ensureTour(id);
    await this.prisma.tour.delete({ where: { id } });
    return { message: 'ট্যুর ডিলিট করা হয়েছে' };
  }

  async updateStatus(id: string, status: TourStatus) {
    const tour = await this.ensureTour(id);

    if (tour.status === TourStatus.LOCKED && status !== TourStatus.LOCKED) {
      throw new BadRequestException('লকড ট্যুর আবার ওপেন করা যাবে না');
    }

    return this.prisma.tour.update({ where: { id }, data: { status } });
  }

  async addMember(tourId: string, dto: AddTourMemberDto) {
    await this.ensureEditableTour(tourId);

    const registeredMember = await this.prisma.user.findFirst({
      where: {
        id: dto.userId,
        role: Role.MEMBER,
        deletedAt: null,
      },
    });

    if (!registeredMember) {
      throw new BadRequestException('রেজিস্ট্রেশন করা মেম্বার নির্বাচন করুন');
    }

    return this.prisma.tourMember.upsert({
      where: {
        tourId_userId: {
          tourId,
          userId: registeredMember.id,
        },
      },
      create: {
        tourId,
        userId: registeredMember.id,
        isActive: true,
      },
      update: {
        isActive: true,
      },
      include: { user: { select: this.userSelect() } },
    });
  }

  listMembers(tourId: string) {
    return this.prisma.tourMember.findMany({
      where: { tourId },
      include: { user: { select: this.userSelect() } },
      orderBy: [{ isActive: 'desc' }, { joinedAt: 'asc' }],
    });
  }

  async setMemberStatus(tourId: string, memberId: string, isActive: boolean) {
    await this.ensureEditableTour(tourId);
    const member = await this.prisma.tourMember.findFirst({
      where: { id: memberId, tourId },
    });

    if (!member) {
      throw new NotFoundException('ট্যুর মেম্বার পাওয়া যায়নি');
    }

    return this.prisma.tourMember.update({
      where: { id: memberId },
      data: { isActive },
      include: { user: { select: this.userSelect() } },
    });
  }

  removeMember(tourId: string, memberId: string) {
    return this.setMemberStatus(tourId, memberId, false);
  }

  async ensureTourMember(tourId: string, userId: string) {
    const member = await this.prisma.tourMember.findFirst({
      where: { tourId, userId },
    });

    if (!member) {
      throw new BadRequestException('ইউজারকে অবশ্যই ট্যুর মেম্বার হতে হবে');
    }

    return member;
  }

  async ensureTourMembers(tourId: string, userIds: string[]) {
    const uniqueIds = [...new Set(userIds)];
    const members = await this.prisma.tourMember.findMany({
      where: { tourId, userId: { in: uniqueIds } },
    });

    if (members.length !== uniqueIds.length) {
      throw new BadRequestException('সিলেক্ট করা সবাইকে ট্যুর মেম্বার হতে হবে');
    }

    return members;
  }

  async ensureEditableTour(id: string) {
    const tour = await this.ensureTour(id);

    const nonEditableStatuses: TourStatus[] = [
      TourStatus.COMPLETED,
      TourStatus.LOCKED,
      TourStatus.CANCELLED,
    ];

    if (nonEditableStatuses.includes(tour.status)) {
      throw new BadRequestException('সম্পন্ন, লকড বা বাতিল ট্যুর এডিট করা যাবে না');
    }

    return tour;
  }

  async ensureTour(id: string) {
    const tour = await this.prisma.tour.findUnique({ where: { id } });

    if (!tour) {
      throw new NotFoundException('ট্যুর পাওয়া যায়নি');
    }

    return tour;
  }

  private tourInclude(): Prisma.TourInclude {
    return {
      createdBy: { select: this.userSelect() },
      members: { include: { user: { select: this.userSelect() } } },
      _count: { select: { expenses: true, loans: true, fuelExpenses: true, settlements: true } },
    };
  }

  private cleanRequirements(requirements?: string[]) {
    return [...new Set((requirements ?? []).map((item) => item.trim()).filter(Boolean))];
  }

  private userSelect(): Prisma.UserSelect {
    return {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      avatarUrl: true,
      status: true,
    };
  }
}
