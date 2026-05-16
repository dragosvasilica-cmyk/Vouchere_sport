import { Injectable } from '@nestjs/common';
import { createHash, randomUUID, scryptSync, timingSafeEqual } from 'crypto';

@Injectable()
export class CredentialsService {
  hashPassword(plainText: string): string {
    const salt = randomUUID().replace(/-/g, '');
    const derived = scryptSync(plainText, salt, 64).toString('hex');
    return `s2$${salt}$${derived}`;
  }

  verifyPassword(plainText: string, stored: string): boolean {
    if (stored.startsWith('plain:')) {
      const expected = Buffer.from(stored.slice('plain:'.length), 'utf8');
      const provided = Buffer.from(plainText, 'utf8');
      if (expected.length !== provided.length) {
        return false;
      }
      return timingSafeEqual(expected, provided);
    }

    const parts = stored.split('$');
    if (parts.length !== 3 || parts[0] !== 's2') {
      return false;
    }

    const [, salt, expectedHex] = parts;
    const calculated = scryptSync(plainText, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (expected.length !== calculated.length) {
      return false;
    }
    return timingSafeEqual(expected, calculated);
  }

  hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }
}

