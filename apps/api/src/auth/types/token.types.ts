export interface AccessTokenPayload {
  sub: string;
  sid: string;
  type: 'access';
  jti: string;
}

export interface VerifiedAccessToken
  extends AccessTokenPayload {
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

export interface RefreshTokenResult {
  token: string;
  tokenHash: string;
  expiresAt: Date;
}