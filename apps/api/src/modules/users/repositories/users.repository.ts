import { RoleAssignment } from '../domain/role-assignment.interface';
import { UserAccount } from '../domain/user-account.interface';
import { UserSession } from '../domain/user-session.interface';

export interface SessionCreateInput {
  id: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}

export interface UsersRepository {
  findByEmail(email: string): Promise<UserAccount | undefined>;
  findById(id: string): Promise<UserAccount | undefined>;
  getActiveRoleAssignments(userId: string, now: Date): Promise<RoleAssignment[]>;
  createSession(input: SessionCreateInput): Promise<void>;
  findSessionByRefreshTokenHash(refreshTokenHash: string): Promise<UserSession | undefined>;
  revokeSessionByRefreshTokenHash(refreshTokenHash: string, reason: string): Promise<void>;
}

export const USERS_REPOSITORY = Symbol('USERS_REPOSITORY');

