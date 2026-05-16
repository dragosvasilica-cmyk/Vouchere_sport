import { RoleCode } from './role-code.enum';
import { RoleScopeType } from './role-scope-type.enum';

export interface AuthRoleAssignment {
  role: RoleCode;
  scopeType: RoleScopeType;
  scopeRefId?: string;
}

