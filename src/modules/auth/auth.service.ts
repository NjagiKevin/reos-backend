import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../../config/prisma.service';
import { RegisterDto, LoginDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    let companyId: string | undefined;
    if (dto.companyName) {
      const company = await this.prisma.company.create({
        data: {
          name: dto.companyName,
          slug: dto.companyName.toLowerCase().replace(/\s+/g, '-') + '-' + Date.now(),
        },
      });
      companyId = company.id;
    }

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        phone: dto.phone,
        firstName: dto.firstName,
        lastName: dto.lastName,
        passwordHash,
        role: dto.role || 'CUSTOMER',
        companyId,
      },
    });

    const tokens = await this.generateTokens(user.id, user.email, user.role);

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await this.generateTokens(user.id, user.email, user.role);

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  async refreshToken(refreshToken: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (!stored || stored.isRevoked || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { isRevoked: true, revokedAt: new Date() },
    });

    return this.generateTokens(stored.userId, stored.user.email, stored.user.role);
  }

  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      await this.prisma.refreshToken.updateMany({
        where: { token: refreshToken, userId },
        data: { isRevoked: true, revokedAt: new Date() },
      });
    }

    await this.prisma.deviceToken.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false },
    });
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        avatar: true,
        isEmailVerified: true,
        isPhoneVerified: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        companyId: true,
        branchId: true,
        createdAt: true,
      },
    });
    return user;
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException('User not found');

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) throw new BadRequestException('Current password is incorrect');

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    await this.prisma.refreshToken.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true, revokedAt: new Date() },
    });

    return { message: 'Password changed successfully' };
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return { message: 'If the email exists, a reset link has been sent' };

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    await this.prisma.otpCode.create({
      data: {
        userId: user.id,
        code: otpCode,
        purpose: 'PASSWORD_RESET',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    return { message: 'If the email exists, a reset link has been sent' };
  }

  async resetPassword(token: string, password: string) {
    const otp = await this.prisma.otpCode.findFirst({
      where: { code: token, purpose: 'PASSWORD_RESET', isUsed: false, expiresAt: { gte: new Date() } },
    });
    if (!otp) throw new BadRequestException('Invalid or expired token');

    const passwordHash = await bcrypt.hash(password, 12);
    await this.prisma.user.update({
      where: { id: otp.userId },
      data: { passwordHash },
    });

    await this.prisma.otpCode.update({
      where: { id: otp.id },
      data: { isUsed: true, usedAt: new Date() },
    });

    await this.prisma.refreshToken.updateMany({
      where: { userId: otp.userId, isRevoked: false },
      data: { isRevoked: true, revokedAt: new Date() },
    });

    return { message: 'Password reset successfully' };
  }

  async verifyEmail(token: string) {
    const otp = await this.prisma.otpCode.findFirst({
      where: { code: token, purpose: 'EMAIL_VERIFICATION', isUsed: false, expiresAt: { gte: new Date() } },
    });
    if (!otp) throw new BadRequestException('Invalid or expired token');

    await this.prisma.user.update({
      where: { id: otp.userId },
      data: { isEmailVerified: true },
    });

    await this.prisma.otpCode.update({
      where: { id: otp.id },
      data: { isUsed: true, usedAt: new Date() },
    });

    return { message: 'Email verified successfully' };
  }

  async getSessions(userId: string) {
    return this.prisma.userSession.findMany({
      where: { userId, isActive: true },
      orderBy: { lastActivity: 'desc' },
    });
  }

  async revokeAllSessions(userId: string) {
    await this.prisma.userSession.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false },
    });
    await this.prisma.refreshToken.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true, revokedAt: new Date() },
    });
    return { message: 'All sessions revoked' };
  }

  private async generateTokens(userId: string, email: string, role: string) {
    const payload = { sub: userId, email, role };

    const accessToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_ACCESS_SECRET || 'access-secret',
      expiresIn: process.env.JWT_ACCESS_EXPIRATION || '15m',
    });

    const refreshTokenValue = uuidv4();
    const refreshExpiresIn = process.env.JWT_REFRESH_EXPIRATION || '7d';

    let expiresMs = 7 * 24 * 60 * 60 * 1000;
    const match = refreshExpiresIn.match(/^(\d+)([dhms])$/);
    if (match) {
      const num = parseInt(match[1]);
      const unit = match[2];
      const multipliers: Record<string, number> = { d: 86400000, h: 3600000, m: 60000, s: 1000 };
      expiresMs = num * (multipliers[unit] || 86400000);
    }

    await this.prisma.refreshToken.create({
      data: {
        userId,
        token: refreshTokenValue,
        family: uuidv4(),
        expiresAt: new Date(Date.now() + expiresMs),
      },
    });

    return {
      accessToken,
      refreshToken: refreshTokenValue,
      expiresIn: expiresMs,
    };
  }

  private sanitizeUser(user: any) {
    const { passwordHash, twoFactorSecret, ...rest } = user;
    return rest;
  }
}
