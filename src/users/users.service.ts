import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role, TourStatus } from '@prisma/client';
import { assertAvatarImageSize } from '../common/avatar-image.util';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.UserCreateInput) {
    assertAvatarImageSize(data.avatarUrl);

    return this.prisma.user.create({ data });
  }

  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findPublicById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        avatarUrl: true,
        drivingLicenseNumber: true,
        motorcycleRegistrationNumber: true,
        motorcycleModel: true,
        status: true,
        createdAt: true,
      },
    });
  }

  list(role?: Role) {
    return this.prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(role ? { role } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        avatarUrl: true,
        drivingLicenseNumber: true,
        motorcycleRegistrationNumber: true,
        motorcycleModel: true,
        status: true,
        createdAt: true,
        tourMembers: {
          select: {
            id: true,
            isActive: true,
            joinedAt: true,
            tour: {
              select: {
                id: true,
                title: true,
                startLocation: true,
                destination: true,
                startDate: true,
                endDate: true,
                status: true,
              },
            },
          },
          orderBy: { joinedAt: 'desc' },
        },
        _count: { select: { tourMembers: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findAdminDetails(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: this.adminUserSelect(),
    });

    if (!user) {
      throw new NotFoundException('ইউজার পাওয়া যায়নি');
    }

    return user;
  }

  async update(userId: string, dto: UpdateUserDto) {
    assertAvatarImageSize(dto.avatarUrl);

    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });

    if (!user) {
      throw new NotFoundException('ইউজার পাওয়া যায়নি');
    }

    if (dto.email && dto.email.toLowerCase() !== user.email) {
      const existing = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });

      if (existing) {
        throw new BadRequestException('এই ইমেইল দিয়ে আগে থেকেই অ্যাকাউন্ট আছে');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          name: dto.name,
          email: dto.email ? dto.email.toLowerCase() : undefined,
          phone: dto.phone,
          avatarUrl: dto.avatarUrl,
          drivingLicenseNumber: dto.drivingLicenseNumber,
          motorcycleRegistrationNumber: dto.motorcycleRegistrationNumber,
          motorcycleModel: dto.motorcycleModel,
          status: dto.status,
        },
      });

      if (dto.status === 'INACTIVE') {
        await tx.tourMember.updateMany({
          where: {
            userId,
            isActive: true,
            tour: { status: TourStatus.ACTIVE },
          },
          data: { isActive: false },
        });
      }
    });

    return this.findAdminDetails(userId);
  }

  updateSelf(userId: string, dto: UpdateUserDto) {
    return this.update(userId, {
      ...dto,
      status: undefined,
    });
  }

  async removeSelf(userId: string) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });

    if (!user) {
      throw new NotFoundException('ইউজার পাওয়া যায়নি');
    }

    if (user.role === Role.ADMIN) {
      const adminCount = await this.prisma.user.count({
        where: {
          role: Role.ADMIN,
          deletedAt: null,
        },
      });

      if (adminCount <= 1) {
        throw new BadRequestException('কমপক্ষে একজন অ্যাডমিন থাকতে হবে। শেষ অ্যাডমিন অ্যাকাউন্ট ডিলিট করা যাবে না');
      }
    }

    await this.prisma.$transaction([
      this.prisma.refreshToken.deleteMany({ where: { userId } }),
      this.prisma.tourMember.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
      }),
      this.prisma.user.update({
        where: { id: userId },
        data: {
          status: 'DELETED',
          deletedAt: new Date(),
        },
      }),
    ]);

    return { message: 'আপনার অ্যাকাউন্ট ডিলিট করা হয়েছে' };
  }

  async removeMember(userId: string, performedById: string) {
    if (userId === performedById) {
      throw new BadRequestException('নিজের অ্যাকাউন্ট ডিলিট করা যাবে না');
    }

    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });

    if (!user) {
      throw new NotFoundException('ইউজার পাওয়া যায়নি');
    }

    if (user.role === Role.ADMIN) {
      throw new BadRequestException('অ্যাডমিন অ্যাকাউন্ট এখানে ডিলিট করা যাবে না');
    }

    if (user.status !== 'INACTIVE') {
      throw new BadRequestException('শুধু ইনঅ্যাক্টিভ মেম্বার রিমুভ করা যাবে');
    }

    await this.prisma.$transaction([
      this.prisma.refreshToken.deleteMany({ where: { userId } }),
      this.prisma.tourMember.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
      }),
      this.prisma.user.update({
        where: { id: userId },
        data: {
          status: 'DELETED',
          deletedAt: new Date(),
        },
      }),
    ]);

    return { message: 'মেম্বার ডিলিট করা হয়েছে' };
  }

  async updateRole(userId: string, role: Role, performedById: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('ইউজার পাওয়া যায়নি');
    }

    if (user.id === performedById && role !== Role.ADMIN) {
      throw new BadRequestException('নিজের অ্যাডমিন রোল সরানো যাবে না');
    }

    if (user.role === Role.ADMIN && role !== Role.ADMIN) {
      const adminCount = await this.prisma.user.count({ where: { role: Role.ADMIN } });

      if (adminCount <= 1) {
        throw new BadRequestException('কমপক্ষে একজন অ্যাডমিন থাকতে হবে');
      }
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { role },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        avatarUrl: true,
        drivingLicenseNumber: true,
        motorcycleRegistrationNumber: true,
        motorcycleModel: true,
        status: true,
      },
    });
  }

  private adminUserSelect(): Prisma.UserSelect {
    return {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      avatarUrl: true,
      drivingLicenseNumber: true,
      motorcycleRegistrationNumber: true,
      motorcycleModel: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      tourMembers: {
        select: {
          id: true,
          isActive: true,
          joinedAt: true,
          tour: {
            select: {
              id: true,
              title: true,
              startLocation: true,
              destination: true,
              startDate: true,
              endDate: true,
              status: true,
            },
          },
        },
        orderBy: { joinedAt: 'desc' },
      },
      _count: { select: { tourMembers: true } },
    };
  }
}
