import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { Role, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuthUser } from '../common/types/auth-user.type';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { UpdateUserDto } from '../users/dto/update-user.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

type RefreshPayload = {
  sub: string;
  exp?: number;
};

const ADMIN_REFRESH_TOKEN_EXPIRES_AT = new Date('9999-12-31T23:59:59.999Z');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.usersService.findByEmail(dto.email);

    if (existing) {
      throw new BadRequestException('এই ইমেইল দিয়ে আগে থেকেই অ্যাকাউন্ট আছে');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.usersService.create({
      name: dto.name,
      email: dto.email.toLowerCase(),
      phone: dto.phone,
      avatarUrl: dto.avatarUrl,
      passwordHash,
      role: Role.MEMBER,
    });

    return this.issueTokenResponse(user);
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email.toLowerCase());

    if (!user) {
      throw new UnauthorizedException('ইমেইল বা পাসওয়ার্ড সঠিক নয়');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);

    if (!passwordMatches) {
      throw new UnauthorizedException('ইমেইল বা পাসওয়ার্ড সঠিক নয়');
    }

    return this.issueTokenResponse(user);
  }

  async refresh(refreshToken: string) {
    try {
      const payload = await this.jwtService.verifyAsync<RefreshPayload>(refreshToken, {
        secret: this.config.get<string>('JWT_REFRESH_SECRET') ?? 'dev-refresh-secret',
        ignoreExpiration: true,
      });
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: { refreshTokens: true },
      });

      if (!user) {
        throw new UnauthorizedException('রিফ্রেশ টোকেন সঠিক নয়');
      }

      const tokenExpiresAt = payload.exp ? payload.exp * 1000 : null;
      const isAdmin = user.role === Role.ADMIN;

      if (!isAdmin && (!tokenExpiresAt || tokenExpiresAt <= Date.now())) {
        throw new UnauthorizedException('রিফ্রেশ টোকেন সঠিক নয়');
      }

      const activeTokens = isAdmin
        ? user.refreshTokens
        : user.refreshTokens.filter((token) => token.expiresAt.getTime() > Date.now());
      const matchedToken = await this.findMatchingToken(refreshToken, activeTokens);

      if (!matchedToken) {
        throw new UnauthorizedException('রিফ্রেশ টোকেন সঠিক নয়');
      }

      await this.prisma.refreshToken.delete({ where: { id: matchedToken.id } });
      return this.issueTokenResponse(user);
    } catch {
      throw new UnauthorizedException('রিফ্রেশ টোকেন সঠিক নয়');
    }
  }

  async logout(userId: string, refreshToken?: string) {
    if (!refreshToken) {
      await this.prisma.refreshToken.deleteMany({ where: { userId } });
      return { message: 'লগআউট করা হয়েছে' };
    }

    const tokens = await this.prisma.refreshToken.findMany({ where: { userId } });
    const matchedToken = await this.findMatchingToken(refreshToken, tokens);

    if (matchedToken) {
      await this.prisma.refreshToken.delete({ where: { id: matchedToken.id } });
    }

    return { message: 'লগআউট করা হয়েছে' };
  }

  async profile(user: AuthUser) {
    return this.usersService.findPublicById(user.id);
  }

  async updateProfile(userId: string, dto: UpdateUserDto) {
    return this.usersService.updateSelf(userId, dto);
  }

  async deleteProfile(userId: string) {
    return this.usersService.removeSelf(userId);
  }

  private async issueTokenResponse(user: User) {
    const payload = { sub: user.id, email: user.email, role: user.role };
    const isAdmin = user.role === Role.ADMIN;
    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.config.get<string>('JWT_ACCESS_SECRET') ?? 'dev-access-secret',
      expiresIn: this.jwtExpiresIn('JWT_ACCESS_EXPIRES_IN', '15m'),
    });
    const refreshToken = await this.jwtService.signAsync(payload, {
      secret: this.config.get<string>('JWT_REFRESH_SECRET') ?? 'dev-refresh-secret',
      ...(isAdmin ? {} : { expiresIn: this.jwtExpiresIn('JWT_REFRESH_EXPIRES_IN', '7d') }),
    });

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: await bcrypt.hash(refreshToken, 12),
        expiresAt: isAdmin ? ADMIN_REFRESH_TOKEN_EXPIRES_AT : this.refreshExpiryDate(),
      },
    });

    return {
      accessToken,
      refreshToken,
      user: this.sanitizeUser(user),
    };
  }

  private sanitizeUser(user: User) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      avatarUrl: user.avatarUrl,
      drivingLicenseNumber: user.drivingLicenseNumber,
      motorcycleRegistrationNumber: user.motorcycleRegistrationNumber,
      motorcycleModel: user.motorcycleModel,
      status: user.status,
    };
  }

  private async findMatchingToken(
    refreshToken: string,
    tokens: Array<{ id: string; tokenHash: string }>,
  ) {
    for (const token of tokens) {
      if (await bcrypt.compare(refreshToken, token.tokenHash)) {
        return token;
      }
    }

    return null;
  }

  private refreshExpiryDate() {
    const value = this.config.get<string>('JWT_REFRESH_EXPIRES_IN') ?? '7d';
    const match = /^(\d+)([dhm])$/.exec(value);

    if (!match) {
      return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    }

    const amount = Number(match[1]);
    const unit = match[2];
    const multiplier =
      unit === 'd' ? 24 * 60 * 60 * 1000 : unit === 'h' ? 60 * 60 * 1000 : 60 * 1000;

    return new Date(Date.now() + amount * multiplier);
  }

  private jwtExpiresIn(key: string, fallback: string): JwtSignOptions['expiresIn'] {
    return (this.config.get<string>(key) ?? fallback) as JwtSignOptions['expiresIn'];
  }
}
