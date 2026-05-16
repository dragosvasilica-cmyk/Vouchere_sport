import { AuthRoleAssignment } from './auth-role-assignment.interface';

export interface AuthRequestContext {
  userId: string;
  email: string;
  sessionId: string;
  roles: AuthRoleAssignment[];
}

