import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { REQUIRED_ROLES_KEY } from '../auth/require-roles.decorator';
import { REQUIRED_SCOPE_KEY, ScopeRequirement } from '../auth/require-scope.decorator';
import { RoleCode } from '../auth/role-code.enum';
import { RoleScopeType } from '../auth/role-scope-type.enum';
import { RequestWithAuth } from '../auth/request-with-auth.interface';

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<RoleCode[]>(REQUIRED_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const scopeRequirement = this.reflector.getAllAndOverride<ScopeRequirement | undefined>(
      REQUIRED_SCOPE_KEY,
      [context.getHandler(), context.getClass()],
    );

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const authContext = request.authContext;
    if (!authContext) {
      throw new UnauthorizedException('Missing auth context');
    }

    const requestScopeValue = scopeRequirement
      ? String(
          request.params?.[scopeRequirement.requestKey] ??
            request.query?.[scopeRequirement.requestKey] ??
            request.body?.[scopeRequirement.requestKey] ??
            '',
        )
      : '';

    const hasRole = authContext.roles.some((assignment) => {
      if (!requiredRoles.includes(assignment.role)) {
        return false;
      }

      if (!scopeRequirement) {
        return true;
      }

      if (assignment.scopeType === RoleScopeType.Global) {
        return true;
      }

      if (assignment.scopeType !== scopeRequirement.scopeType) {
        return false;
      }

      if (!requestScopeValue) {
        return false;
      }

      return assignment.scopeRefId === requestScopeValue;
    });

    if (!hasRole) {
      throw new ForbiddenException('Insufficient role or scope');
    }

    return true;
  }
}

