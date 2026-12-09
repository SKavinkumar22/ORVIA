export interface SessionContext {
  ipAddress?: string;
  userAgent?: string;
}

export interface CreateSessionInput {
  userId: string;
  expectedPasswordHash: string;
  context?: SessionContext;
}

export interface CreatedSession {
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  accessExpiresIn: number;
  refreshExpiresAt: Date;
}