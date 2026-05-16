import { AuthRoleAssignment } from '../../../common/auth/auth-role-assignment.interface';
import { AuthNavigationResponse } from './auth-navigation-response.dto';

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    roles: AuthRoleAssignment[];
  };
  navigation: AuthNavigationResponse;
}
