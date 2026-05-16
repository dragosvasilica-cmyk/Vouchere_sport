import { RoleCode } from '../../../common/auth/role-code.enum';
import { RoleScopeType } from '../../../common/auth/role-scope-type.enum';

export type PortalKey = 'ADMINISTRATOR' | 'MUNICIPALITY' | 'AFFILIATE' | 'SCHOOL' | 'PARENT';

export interface NavigationMenuItem {
  key: string;
  label: string;
  path: string;
}

export interface NavigationPortal {
  portalKey: PortalKey;
  role: RoleCode;
  roleLabel: string;
  scopeType: RoleScopeType;
  scopeRefId?: string;
  title: string;
  landingPath: string;
  menu: NavigationMenuItem[];
}

export interface AuthNavigationResponse {
  defaultPortalKey: PortalKey;
  defaultLandingPath: string;
  portals: NavigationPortal[];
}
