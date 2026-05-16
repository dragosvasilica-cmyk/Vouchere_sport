import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { AuthRoleAssignment } from '../../common/auth/auth-role-assignment.interface';
import { AuthRequestContext } from '../../common/auth/auth-request-context.interface';
import { RoleCode } from '../../common/auth/role-code.enum';
import { RoleScopeType } from '../../common/auth/role-scope-type.enum';
import { JwtClaims } from '../../common/auth/jwt-claims.interface';
import { UsersService } from '../users/users.service';
import {
  AuthNavigationResponse,
  NavigationMenuItem,
  NavigationPortal,
  PortalKey,
} from './dto/auth-navigation-response.dto';
import { AuthTokenResponse } from './dto/auth-token-response.dto';
import { LoginDto } from './dto/login.dto';

type TokenType = 'access' | 'refresh';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(
    dto: LoginDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthTokenResponse> {
    const user = await this.usersService.findActiveUserByEmail(dto.email);
    const passwordOk = this.usersService.verifyPassword(user, dto.password);
    if (!passwordOk) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const roles = await this.usersService.getActiveRoles(user.id, new Date());
    const authRoles = roles.map<AuthRoleAssignment>((role) => ({
      role: role.role,
      scopeType: role.scopeType,
      scopeRefId: role.scopeRefId,
    }));

    return this.issueTokens(
      {
        userId: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        roles: authRoles,
      },
      meta,
    );
  }

  verifyAccessToken(token: string): JwtClaims {
    try {
      const claims = this.jwtService.verify<JwtClaims>(token, {
        secret: this.getAccessSecret(),
      });
      if (claims.tokenType !== 'access') {
        throw new UnauthorizedException('Invalid token type');
      }
      return claims;
    } catch {
      throw new UnauthorizedException('Invalid access token');
    }
  }

  async refresh(
    refreshToken: string,
    meta?: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthTokenResponse> {
    const claims = this.verifyRefreshToken(refreshToken);
    const refreshTokenHash = this.usersService.hashRefreshToken(refreshToken);
    const session = await this.usersService.findSessionByTokenHash(refreshTokenHash);
    if (!session) {
      throw new UnauthorizedException('Session expired or revoked');
    }

    const user = await this.usersService.findById(claims.sub);
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('User is inactive');
    }

    await this.usersService.revokeSessionByTokenHash(refreshTokenHash, 'rotated');
    const roles = await this.usersService.getActiveRoles(user.id, new Date());
    const authRoles = roles.map<AuthRoleAssignment>((role) => ({
      role: role.role,
      scopeType: role.scopeType,
      scopeRefId: role.scopeRefId,
    }));

    return this.issueTokens(
      {
        userId: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        roles: authRoles,
      },
      meta,
    );
  }

  async logout(refreshToken: string): Promise<void> {
    const hash = this.usersService.hashRefreshToken(refreshToken);
    await this.usersService.revokeSessionByTokenHash(hash, 'logout');
  }

  getNavigationForUser(user: AuthRequestContext): AuthNavigationResponse {
    return this.buildNavigation(user.roles);
  }

  private verifyRefreshToken(token: string): JwtClaims {
    try {
      const claims = this.jwtService.verify<JwtClaims>(token, {
        secret: this.getRefreshSecret(),
      });
      if (claims.tokenType !== 'refresh') {
        throw new UnauthorizedException('Invalid token type');
      }
      return claims;
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  private async issueTokens(
    user: {
      userId: string;
      email: string;
      firstName: string;
      lastName: string;
      roles: AuthRoleAssignment[];
    },
    meta?: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthTokenResponse> {
    const sessionId = randomUUID();
    const accessClaims: JwtClaims = {
      sub: user.userId,
      email: user.email,
      tokenType: 'access',
      sessionId,
      roles: user.roles,
    };
    const refreshClaims: JwtClaims = {
      sub: user.userId,
      email: user.email,
      tokenType: 'refresh',
      sessionId,
      roles: user.roles,
    };

    const accessToken = await this.jwtService.signAsync(accessClaims, {
      secret: this.getAccessSecret(),
      expiresIn: this.getAccessTtl(),
    });
    const refreshToken = await this.jwtService.signAsync(refreshClaims, {
      secret: this.getRefreshSecret(),
      expiresIn: this.getRefreshTtl(),
    });

    const refreshTokenHash = this.usersService.hashRefreshToken(refreshToken);
    const refreshTokenExpiresAt = this.computeExpiresAt(this.getRefreshTtl());
    const accessTokenExpiresAt = this.computeExpiresAt(this.getAccessTtl());

    await this.usersService.createSession({
      id: sessionId,
      userId: user.userId,
      refreshTokenHash,
      expiresAt: refreshTokenExpiresAt,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    return {
      accessToken,
      refreshToken,
      accessTokenExpiresAt: accessTokenExpiresAt.toISOString(),
      refreshTokenExpiresAt: refreshTokenExpiresAt.toISOString(),
      user: {
        id: user.userId,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        roles: user.roles,
      },
      navigation: this.buildNavigation(user.roles),
    };
  }

  private buildNavigation(roles: AuthRoleAssignment[]): AuthNavigationResponse {
    const mapped = roles
      .map((assignment) => this.mapAssignmentToPortal(assignment))
      .filter((portal): portal is NavigationPortal => portal !== null);

    if (mapped.length === 0) {
      return {
        defaultPortalKey: 'PARENT',
        defaultLandingPath: '/app/unauthorized',
        portals: [],
      };
    }

    const sorted = [...mapped].sort(
      (a, b) => this.getRolePriority(a.role) - this.getRolePriority(b.role),
    );

    const uniquePortals: NavigationPortal[] = [];
    const seen = new Set<string>();
    for (const portal of sorted) {
      const dedupeKey = `${portal.portalKey}:${portal.scopeRefId ?? 'GLOBAL'}`;
      if (seen.has(dedupeKey)) {
        continue;
      }
      seen.add(dedupeKey);
      uniquePortals.push(portal);
    }

    const defaultPortal = uniquePortals[0];
    return {
      defaultPortalKey: defaultPortal.portalKey,
      defaultLandingPath: defaultPortal.landingPath,
      portals: uniquePortals,
    };
  }

  private mapAssignmentToPortal(assignment: AuthRoleAssignment): NavigationPortal | null {
    switch (assignment.role) {
      case RoleCode.AdminMunicipality:
        return {
          portalKey: 'ADMINISTRATOR',
          role: assignment.role,
          roleLabel: 'Administrator',
          scopeType: assignment.scopeType,
          scopeRefId: assignment.scopeRefId,
          title: 'Administrare Platforma',
          landingPath: '/app/admin/dashboard',
          menu: [
            this.menuItem('admin_dashboard', 'Dashboard', '/app/admin/dashboard'),
            this.menuItem('admin_users', 'Utilizatori si Roluri', '/app/admin/users'),
            this.menuItem('admin_cycles', 'Cicluri Program', '/app/admin/program-cycles'),
            this.menuItem('admin_audit', 'Audit Evenimente', '/app/admin/audit-events'),
          ],
        };
      case RoleCode.FinanceMunicipality:
        return {
          portalKey: 'MUNICIPALITY',
          role: assignment.role,
          roleLabel: 'Primarie/Subordonata',
          scopeType: assignment.scopeType,
          scopeRefId: assignment.scopeRefId,
          title: 'Primarie si Deconturi',
          landingPath: '/app/municipality/dashboard',
          menu: [
            this.menuItem('municipality_dashboard', 'Dashboard', '/app/municipality/dashboard'),
            this.menuItem('municipality_cycles', 'Cicluri Lunare', '/app/municipality/program-cycles'),
            this.menuItem(
              'municipality_eligibility',
              'Eligibilitate',
              '/app/municipality/eligibility',
            ),
            this.menuItem(
              'municipality_proposals',
              'Propuneri Decont',
              '/app/municipality/settlement/proposals',
            ),
            this.menuItem(
              'municipality_batches',
              'Batch-uri Plata',
              '/app/municipality/settlement/batches',
            ),
            this.menuItem('municipality_export', 'Export Trezorerie', '/app/municipality/treasury-export'),
          ],
        };
      case RoleCode.AffiliateManager:
      case RoleCode.AffiliateCoach: {
        const roleLabel =
          assignment.role === RoleCode.AffiliateManager ? 'Club Sportiv - Manager' : 'Club Sportiv - Antrenor';
        const scopeSuffix = this.scopeSuffix('affiliateId', assignment.scopeRefId);
        return {
          portalKey: 'AFFILIATE',
          role: assignment.role,
          roleLabel,
          scopeType: assignment.scopeType,
          scopeRefId: assignment.scopeRefId,
          title: 'Portal Club Sportiv',
          landingPath: `/app/affiliate/dashboard${scopeSuffix}`,
          menu: [
            this.menuItem('affiliate_dashboard', 'Dashboard', `/app/affiliate/dashboard${scopeSuffix}`),
            this.menuItem('affiliate_attendance', 'Pontaj', `/app/attendance/grid${scopeSuffix}`),
            this.menuItem(
              'affiliate_medical',
              'Documente Medicale',
              `/app/attendance/medical-documents${scopeSuffix}`,
            ),
            this.menuItem('affiliate_close_month', 'Inchidere Luna', `/app/attendance/month-close${scopeSuffix}`),
            this.menuItem(
              'affiliate_settlement',
              'Status Decont',
              `/app/affiliate/settlement/proposals${scopeSuffix}`,
            ),
          ],
        };
      }
      case RoleCode.SchoolValidator: {
        const scopeSuffix = this.scopeSuffix('schoolId', assignment.scopeRefId);
        return {
          portalKey: 'SCHOOL',
          role: assignment.role,
          roleLabel: 'Scoala',
          scopeType: assignment.scopeType,
          scopeRefId: assignment.scopeRefId,
          title: 'Portal Scoala',
          landingPath: `/app/school/dashboard${scopeSuffix}`,
          menu: [
            this.menuItem('school_dashboard', 'Dashboard', `/app/school/dashboard${scopeSuffix}`),
            this.menuItem(
              'school_beneficiary_applications',
              'Cereri Beneficiari',
              `/app/school/beneficiary-applications${scopeSuffix}`,
            ),
            this.menuItem(
              'school_validate',
              'Validare Elevi',
              `/app/school/validate-student${scopeSuffix}`,
            ),
          ],
        };
      }
      case RoleCode.Parent:
        return {
          portalKey: 'PARENT',
          role: assignment.role,
          roleLabel: 'Elev/Parinte',
          scopeType: assignment.scopeType,
          scopeRefId: assignment.scopeRefId,
          title: 'Portal Elev/Parinte',
          landingPath: '/app/parent/dashboard',
          menu: [
            this.menuItem('parent_dashboard', 'Dashboard', '/app/parent/dashboard'),
            this.menuItem(
              'parent_beneficiary_wizard',
              'Inscriere Beneficiar',
              '/app/parent/beneficiary-wizard',
            ),
            this.menuItem(
              'parent_beneficiary_applications',
              'Status Inscrieri',
              '/app/parent/beneficiary-applications',
            ),
            this.menuItem('parent_wallet', 'Portofel Token', '/app/parent/student-wallet'),
            this.menuItem('parent_attendance', 'Prezente', '/app/parent/attendance-overview'),
            this.menuItem('parent_notifications', 'Notificari', '/app/parent/notifications'),
          ],
        };
      default:
        return null;
    }
  }

  private menuItem(key: string, label: string, path: string): NavigationMenuItem {
    return { key, label, path };
  }

  private scopeSuffix(paramName: string, scopeRefId?: string): string {
    if (!scopeRefId) {
      return '';
    }
    return `?${paramName}=${encodeURIComponent(scopeRefId)}`;
  }

  private getRolePriority(role: RoleCode): number {
    const priorities: Record<RoleCode, number> = {
      [RoleCode.AdminMunicipality]: 10,
      [RoleCode.FinanceMunicipality]: 20,
      [RoleCode.AffiliateManager]: 30,
      [RoleCode.AffiliateCoach]: 40,
      [RoleCode.SchoolValidator]: 50,
      [RoleCode.Parent]: 60,
    };
    return priorities[role] ?? 1000;
  }

  private computeExpiresAt(ttl: string): Date {
    const nowMs = Date.now();
    const ttlMs = this.parseTtlToMs(ttl);
    return new Date(nowMs + ttlMs);
  }

  private parseTtlToMs(ttl: string): number {
    const match = ttl.match(/^(\d+)([smhd])$/);
    if (!match) {
      return 15 * 60 * 1000;
    }
    const value = Number(match[1]);
    const unit = match[2];
    const multipliers: Record<string, number> = {
      s: 1000,
      m: 60 * 1000,
      h: 60 * 60 * 1000,
      d: 24 * 60 * 60 * 1000,
    };
    return value * multipliers[unit];
  }

  private getAccessSecret(): string {
    return this.configService.get<string>('JWT_ACCESS_SECRET') ?? 'dev-access-secret';
  }

  private getRefreshSecret(): string {
    return this.configService.get<string>('JWT_REFRESH_SECRET') ?? 'dev-refresh-secret';
  }

  private getAccessTtl(): string {
    return this.configService.get<string>('JWT_ACCESS_TTL') ?? '15m';
  }

  private getRefreshTtl(): string {
    return this.configService.get<string>('JWT_REFRESH_TTL') ?? '30d';
  }
}
