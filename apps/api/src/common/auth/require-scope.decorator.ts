import { SetMetadata } from '@nestjs/common';
import { RoleScopeType } from './role-scope-type.enum';

export interface ScopeRequirement {
  scopeType: RoleScopeType;
  requestKey: string;
}

export const REQUIRED_SCOPE_KEY = 'required_scope';
export const RequireScope = (scopeType: RoleScopeType, requestKey: string) =>
  SetMetadata(REQUIRED_SCOPE_KEY, { scopeType, requestKey } as ScopeRequirement);

