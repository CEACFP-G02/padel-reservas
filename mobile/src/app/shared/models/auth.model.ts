import { User } from './user.model';

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  phone?: string;
  /** One of `GET /clubs/public`; omitted → the default club. */
  clubId?: number;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface RefreshTokenResponse {
  accessToken: string;
}
