import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { RoleCode } from '../../../common/auth/role-code.enum';
import { RoleScopeType } from '../../../common/auth/role-scope-type.enum';
import { PG_POOL } from '../../../common/db/postgres.constants';
import { RoleAssignment } from '../domain/role-assignment.interface';
import { UserAccount } from '../domain/user-account.interface';
import { UserSession } from '../domain/user-session.interface';
import { SessionCreateInput, UsersRepository } from './users.repository';

interface UserAccountRow {
  id: string;
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  status: UserAccount['status'];
}

interface RoleAssignmentRow {
  role: string;
  scope_type: string;
  scope_ref_id: string | null;
  is_active: boolean;
  active_from: Date;
  active_until: Date | null;
}

interface UserSessionRow {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  revoked_reason: string | null;
  ip_address: string | null;
  user_agent: string | null;
}

@Injectable()
export class PostgresUsersRepository implements UsersRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async findByEmail(email: string): Promise<UserAccount | undefined> {
    const result = await this.pool.query<UserAccountRow>(
      `
        SELECT id, email, password_hash, first_name, last_name, status
        FROM users.user_account
        WHERE lower(email) = lower($1) AND deleted_at IS NULL
        LIMIT 1
      `,
      [email],
    );

    if (result.rowCount === 0) {
      return undefined;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      firstName: row.first_name,
      lastName: row.last_name,
      status: row.status,
    };
  }

  async findById(id: string): Promise<UserAccount | undefined> {
    const result = await this.pool.query<UserAccountRow>(
      `
        SELECT id, email, password_hash, first_name, last_name, status
        FROM users.user_account
        WHERE id = $1 AND deleted_at IS NULL
        LIMIT 1
      `,
      [id],
    );

    if (result.rowCount === 0) {
      return undefined;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      firstName: row.first_name,
      lastName: row.last_name,
      status: row.status,
    };
  }

  async getActiveRoleAssignments(userId: string, now: Date): Promise<RoleAssignment[]> {
    const result = await this.pool.query<RoleAssignmentRow>(
      `
        SELECT role, scope_type, scope_ref_id, is_active, active_from, active_until
        FROM users.user_role_assignment
        WHERE user_id = $1
          AND is_active = TRUE
          AND active_from <= $2::date
          AND (active_until IS NULL OR active_until >= $2::date)
      `,
      [userId, now.toISOString()],
    );

    return result.rows.map((row) => ({
      userId,
      role: row.role as RoleCode,
      scopeType: row.scope_type as RoleScopeType,
      scopeRefId: row.scope_ref_id ?? undefined,
      isActive: row.is_active,
      activeFrom: row.active_from,
      activeUntil: row.active_until ?? undefined,
    }));
  }

  async createSession(input: SessionCreateInput): Promise<void> {
    await this.pool.query(
      `
        INSERT INTO users.user_session (
          id,
          user_id,
          refresh_token_hash,
          expires_at,
          ip_address,
          user_agent,
          created_by_user_id,
          updated_by_user_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $2, $2)
      `,
      [
        input.id,
        input.userId,
        input.refreshTokenHash,
        input.expiresAt.toISOString(),
        input.ipAddress ?? null,
        input.userAgent ?? null,
      ],
    );
  }

  async findSessionByRefreshTokenHash(refreshTokenHash: string): Promise<UserSession | undefined> {
    const result = await this.pool.query<UserSessionRow>(
      `
        SELECT id, user_id, refresh_token_hash, expires_at, revoked_at, revoked_reason, ip_address, user_agent
        FROM users.user_session
        WHERE refresh_token_hash = $1
          AND revoked_at IS NULL
          AND expires_at > now()
        LIMIT 1
      `,
      [refreshTokenHash],
    );

    if (result.rowCount === 0) {
      return undefined;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      refreshTokenHash: row.refresh_token_hash,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at ?? undefined,
      revokedReason: row.revoked_reason ?? undefined,
      ipAddress: row.ip_address ?? undefined,
      userAgent: row.user_agent ?? undefined,
    };
  }

  async revokeSessionByRefreshTokenHash(refreshTokenHash: string, reason: string): Promise<void> {
    await this.pool.query(
      `
        UPDATE users.user_session
        SET revoked_at = now(),
            revoked_reason = $2,
            updated_at = now()
        WHERE refresh_token_hash = $1
          AND revoked_at IS NULL
      `,
      [refreshTokenHash, reason],
    );
  }
}

