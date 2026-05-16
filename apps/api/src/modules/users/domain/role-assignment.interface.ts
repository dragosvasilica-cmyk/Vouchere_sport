import { RoleCode } from '../../../common/auth/role-code.enum';
import { RoleScopeType } from '../../../common/auth/role-scope-type.enum';

export interface RoleAssignment {
  userId: string;
  role: RoleCode;
  scopeType: RoleScopeType;
  scopeRefId?: string;
  isActive: boolean;
  activeFrom: Date;
  activeUntil?: Date;
}

