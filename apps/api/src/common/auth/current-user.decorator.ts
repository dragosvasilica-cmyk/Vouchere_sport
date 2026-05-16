import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthRequestContext } from './auth-request-context.interface';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthRequestContext | undefined => {
    const request = ctx.switchToHttp().getRequest<{ authContext?: AuthRequestContext }>();
    return request.authContext;
  },
);

