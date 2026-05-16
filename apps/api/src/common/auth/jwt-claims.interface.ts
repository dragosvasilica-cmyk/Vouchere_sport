import { AuthRoleAssignment } from './auth-role-assignment.interface';

export interface JwtClaims {
  sub: string;
  email: string;
  tokenType: 'access' | 'refresh';
  sessionId: string;
  roles: AuthRoleAssignment[];
}

