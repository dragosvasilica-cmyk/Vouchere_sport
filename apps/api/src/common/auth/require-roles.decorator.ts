import { SetMetadata } from '@nestjs/common';
import { RoleCode } from './role-code.enum';

export const REQUIRED_ROLES_KEY = 'required_roles';
export const RequireRoles = (...roles: RoleCode[]) => SetMetadata(REQUIRED_ROLES_KEY, roles);

