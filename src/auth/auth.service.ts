import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RefreshSession, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

interface SessionContext {
  userAgent?: string;
  ipAddress?: string;
}

interface RefreshTokenPayload {
  sub: string;
  sid: string;
  jti: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(dto: LoginDto, sessionContext?: SessionContext): Promise<TokenPair> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug: dto.tenantSlug },
    });
    if (!tenant?.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const user = await this.prisma.user.findUnique({
      where: {
        tenantId_email: {
          tenantId: tenant.id,
          email: dto.email.toLowerCase(),
        },
      },
    });

    if (!user?.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const matches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.issueTokensWithSession(user, sessionContext);
  }

  async refresh(refreshToken: string, sessionContext?: SessionContext): Promise<TokenPair> {
    const payload = await this.verifyRefreshToken(refreshToken);
    const tokenHash = this.hashToken(refreshToken);

    const refreshSession = await this.prisma.refreshSession.findUnique({
      where: { id: payload.sid },
      include: { user: true },
    });

    if (!refreshSession || refreshSession.userId !== payload.sub || refreshSession.tokenJti !== payload.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (refreshSession.revokedAt || refreshSession.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh session is expired or revoked');
    }
    if (refreshSession.tokenHash !== tokenHash) {
      // Reuse detection: revoke all active sessions for this user if token hash mismatch occurs.
      await this.prisma.refreshSession.updateMany({
        where: { userId: refreshSession.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected');
    }
    if (!refreshSession.user.isActive) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return this.rotateRefreshSession(refreshSession, refreshSession.user, sessionContext);
  }

  async logout(refreshToken: string): Promise<void> {
    const payload = await this.verifyRefreshToken(refreshToken);
    const tokenHash = this.hashToken(refreshToken);
    const now = new Date();

    const refreshSession = await this.prisma.refreshSession.findUnique({
      where: { id: payload.sid },
    });
    if (!refreshSession || refreshSession.userId !== payload.sub || refreshSession.tokenJti !== payload.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (refreshSession.expiresAt <= now) {
      throw new UnauthorizedException('Refresh session is expired');
    }
    if (refreshSession.tokenHash !== tokenHash) {
      // Safe failure on suspicious token replay/mismatch.
      throw new UnauthorizedException('Invalid refresh token');
    }

    // CAS revoke prevents replay: only first logout can revoke an active session.
    const revokeResult = await this.prisma.refreshSession.updateMany({
      where: { id: payload.sid, userId: payload.sub, revokedAt: null, expiresAt: { gt: now } },
      data: { revokedAt: new Date() },
    });
    if (revokeResult.count !== 1) {
      throw new UnauthorizedException('Refresh session already revoked');
    }
  }

  async me(userId: string): Promise<Omit<User, 'passwordHash'>> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    const { passwordHash, ...safeUser } = user;
    void passwordHash;
    return safeUser;
  }

  private async issueTokensWithSession(user: User, sessionContext?: SessionContext): Promise<TokenPair> {
    const accessSecret = this.configService.getOrThrow<string>('jwt.accessSecret');
    const accessExpiresIn = this.configService.getOrThrow<string>('jwt.accessExpiresIn');
    const refreshSecret = this.configService.getOrThrow<string>('jwt.refreshSecret');
    const refreshExpiresIn = this.configService.getOrThrow<string>('jwt.refreshExpiresIn');
    const refreshExpiry = this.parseExpiresInToMs(refreshExpiresIn);

    const sessionId = randomUUID();
    const tokenJti = randomUUID();
    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        tenantId: user.tenantId,
        role: user.role,
        email: user.email,
      },
      { secret: accessSecret, expiresIn: accessExpiresIn as never },
    );
    const refreshToken = await this.jwtService.signAsync(
      { sub: user.id, sid: sessionId, jti: tokenJti },
      { secret: refreshSecret, expiresIn: refreshExpiresIn as never },
    );
    const refreshTokenHash = this.hashToken(refreshToken);

    await this.prisma.refreshSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        tenantId: user.tenantId,
        tokenHash: refreshTokenHash,
        tokenJti,
        expiresAt: new Date(Date.now() + refreshExpiry),
        userAgent: sessionContext?.userAgent,
        ipAddress: sessionContext?.ipAddress,
      },
    });

    return { accessToken, refreshToken };
  }

  private async rotateRefreshSession(
    currentSession: RefreshSession,
    user: User,
    sessionContext?: SessionContext,
  ): Promise<TokenPair> {
    const accessSecret = this.configService.getOrThrow<string>('jwt.accessSecret');
    const accessExpiresIn = this.configService.getOrThrow<string>('jwt.accessExpiresIn');
    const refreshSecret = this.configService.getOrThrow<string>('jwt.refreshSecret');
    const refreshExpiresIn = this.configService.getOrThrow<string>('jwt.refreshExpiresIn');
    const refreshExpiry = this.parseExpiresInToMs(refreshExpiresIn);
    const now = new Date();

    const newSessionId = randomUUID();
    const newTokenJti = randomUUID();

    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        tenantId: user.tenantId,
        role: user.role,
        email: user.email,
      },
      { secret: accessSecret, expiresIn: accessExpiresIn as never },
    );
    const refreshToken = await this.jwtService.signAsync(
      { sub: user.id, sid: newSessionId, jti: newTokenJti },
      { secret: refreshSecret, expiresIn: refreshExpiresIn as never },
    );
    const tokenHash = this.hashToken(refreshToken);

    // Rotation behavior:
    // - revoke previous refresh session
    // - issue a brand new refresh session+token atomically
    await this.prisma.$transaction(async (tx) => {
      // Atomic CAS revoke to prevent refresh race/double-rotation:
      // only one concurrent refresh request can revoke this session.
      const revokeResult = await tx.refreshSession.updateMany({
        where: {
          id: currentSession.id,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now },
      });
      if (revokeResult.count !== 1) {
        throw new UnauthorizedException('Refresh session already rotated or expired');
      }

      // New session is created only after successful CAS revoke of the old one.
      await tx.refreshSession.create({
        data: {
          id: newSessionId,
          userId: user.id,
          tenantId: user.tenantId,
          tokenHash,
          tokenJti: newTokenJti,
          expiresAt: new Date(now.getTime() + refreshExpiry),
          userAgent: sessionContext?.userAgent ?? currentSession.userAgent ?? undefined,
          ipAddress: sessionContext?.ipAddress ?? currentSession.ipAddress ?? undefined,
        },
      });
    });

    return { accessToken, refreshToken };
  }

  private async verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
    try {
      return await this.jwtService.verifyAsync<RefreshTokenPayload>(token, {
        secret: this.configService.getOrThrow<string>('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private parseExpiresInToMs(expiresIn: string): number {
    const parsed = /^(\d+)([smhd])$/.exec(expiresIn.trim());
    if (!parsed) {
      throw new Error(`Unsupported JWT_REFRESH_EXPIRES_IN format: ${expiresIn}`);
    }
    const value = Number(parsed[1]);
    const unit = parsed[2];
    const factor =
      unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
    return value * factor;
  }
}
