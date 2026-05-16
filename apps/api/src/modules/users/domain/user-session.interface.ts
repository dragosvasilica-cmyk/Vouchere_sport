export interface UserSession {
  id: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: Date;
  revokedAt?: Date;
  revokedReason?: string;
  ipAddress?: string;
  userAgent?: string;
}

