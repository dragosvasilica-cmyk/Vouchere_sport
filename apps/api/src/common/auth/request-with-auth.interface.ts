import { Request } from 'express';
import { AuthRequestContext } from './auth-request-context.interface';

export interface RequestWithAuth extends Request {
  authContext?: AuthRequestContext;
}

