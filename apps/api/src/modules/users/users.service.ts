import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { CredentialsService } from '../../common/security/credentials.service';
import { RoleAssignment } from './domain/role-assignment.interface';
import { UserAccount } from './domain/user-account.interface';
import { USERS_REPOSITORY, UsersRepository } from './repositories/users.repository';

@Injectable()
export class UsersService {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly usersRepository: UsersRepository,
    private readonly credentialsService: CredentialsService,
  ) {}

  async findActiveUserByEmail(email: string): Promise<UserAccount> {
    const user = await this.usersRepository.findByEmail(email);
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid credentials');
    }
    return user;
  }

  verifyPassword(user: UserAccount, plainText: string): boolean {
    return this.credentialsService.verifyPassword(plainText, user.passwordHash);
  }

  async getActiveRoles(userId: string, now: Date): Promise<RoleAssignment[]> {
    return this.usersRepository.getActiveRoleAssignments(userId, now);
  }

  hashRefreshToken(rawToken: string): string {
    return this.credentialsService.hashToken(rawToken);
  }

  async createSession(params: {
    id: string;
    userId: string;
    refreshTokenHash: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    await this.usersRepository.createSession(params);
  }

  async findSessionByTokenHash(refreshTokenHash: string) {
    return this.usersRepository.findSessionByRefreshTokenHash(refreshTokenHash);
  }

  async revokeSessionByTokenHash(refreshTokenHash: string, reason: string): Promise<void> {
    await this.usersRepository.revokeSessionByRefreshTokenHash(refreshTokenHash, reason);
  }

  async findById(userId: string): Promise<UserAccount | undefined> {
    return this.usersRepository.findById(userId);
  }
}
