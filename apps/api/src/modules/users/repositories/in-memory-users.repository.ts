import { Injectable } from '@nestjs/common';
import { RoleCode } from '../../../common/auth/role-code.enum';
import { RoleScopeType } from '../../../common/auth/role-scope-type.enum';
import { RoleAssignment } from '../domain/role-assignment.interface';
import { UserAccount } from '../domain/user-account.interface';
import { UserSession } from '../domain/user-session.interface';
import { SessionCreateInput, UsersRepository } from './users.repository';

@Injectable()
export class InMemoryUsersRepository implements UsersRepository {
  private readonly users: UserAccount[] = [
    {
      id: '00000000-0000-0000-0000-000000000001',
      email: 'admin@sport2edu.local',
      passwordHash: 'plain:Password123!',
      firstName: 'Admin',
      lastName: 'Municipality',
      status: 'ACTIVE',
    },
    {
      id: '00000000-0000-0000-0000-000000000002',
      email: 'manager@club.local',
      passwordHash: 'plain:Password123!',
      firstName: 'Affiliate',
      lastName: 'Manager',
      status: 'ACTIVE',
    },
    {
      id: '00000000-0000-0000-0000-000000000003',
      email: 'parent@family.local',
      passwordHash: 'plain:Password123!',
      firstName: 'Parent',
      lastName: 'User',
      status: 'ACTIVE',
    },
    {
      id: '00000000-0000-0000-0000-000000000004',
      email: 'school.validator@school.local',
      passwordHash: 'plain:Password123!',
      firstName: 'School',
      lastName: 'Validator',
      status: 'ACTIVE',
    },
  ];

  private readonly roles: RoleAssignment[] = [
    {
      userId: '00000000-0000-0000-0000-000000000001',
      role: RoleCode.AdminMunicipality,
      scopeType: RoleScopeType.Global,
      isActive: true,
      activeFrom: new Date('2026-01-01T00:00:00.000Z'),
    },
    {
      userId: '00000000-0000-0000-0000-000000000001',
      role: RoleCode.FinanceMunicipality,
      scopeType: RoleScopeType.Global,
      isActive: true,
      activeFrom: new Date('2026-01-01T00:00:00.000Z'),
    },
    {
      userId: '00000000-0000-0000-0000-000000000002',
      role: RoleCode.AffiliateManager,
      scopeType: RoleScopeType.Affiliate,
      scopeRefId: '10000000-0000-0000-0000-000000000001',
      isActive: true,
      activeFrom: new Date('2026-01-01T00:00:00.000Z'),
    },
    {
      userId: '00000000-0000-0000-0000-000000000003',
      role: RoleCode.Parent,
      scopeType: RoleScopeType.Global,
      isActive: true,
      activeFrom: new Date('2026-01-01T00:00:00.000Z'),
    },
    {
      userId: '00000000-0000-0000-0000-000000000004',
      role: RoleCode.SchoolValidator,
      scopeType: RoleScopeType.School,
      scopeRefId: '20000000-0000-0000-0000-000000000001',
      isActive: true,
      activeFrom: new Date('2026-01-01T00:00:00.000Z'),
    },
  ];

  private readonly sessions = new Map<string, UserSession>();

  async findByEmail(email: string): Promise<UserAccount | undefined> {
    return this.users.find((user) => user.email.toLowerCase() === email.toLowerCase());
  }

  async findById(id: string): Promise<UserAccount | undefined> {
    return this.users.find((user) => user.id === id);
  }

  async getActiveRoleAssignments(userId: string, now: Date): Promise<RoleAssignment[]> {
    return this.roles.filter((role) => {
      const fromOk = role.activeFrom <= now;
      const untilOk = !role.activeUntil || role.activeUntil >= now;
      return role.userId === userId && role.isActive && fromOk && untilOk;
    });
  }

  async createSession(input: SessionCreateInput): Promise<void> {
    this.sessions.set(input.refreshTokenHash, {
      id: input.id,
      userId: input.userId,
      refreshTokenHash: input.refreshTokenHash,
      expiresAt: input.expiresAt,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  }

  async findSessionByRefreshTokenHash(refreshTokenHash: string): Promise<UserSession | undefined> {
    const session = this.sessions.get(refreshTokenHash);
    if (!session) {
      return undefined;
    }
    if (session.revokedAt) {
      return undefined;
    }
    if (session.expiresAt < new Date()) {
      return undefined;
    }
    return session;
  }

  async revokeSessionByRefreshTokenHash(refreshTokenHash: string, reason: string): Promise<void> {
    const session = this.sessions.get(refreshTokenHash);
    if (!session) {
      return;
    }
    session.revokedAt = new Date();
    session.revokedReason = reason;
    this.sessions.set(refreshTokenHash, session);
  }
}
