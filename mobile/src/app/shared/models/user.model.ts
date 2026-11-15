import { Role } from './enums';

/** PATCH /auth/me: only the fields to change; `phone: null` clears it. */
export interface UpdateProfileRequest {
  name?: string;
  phone?: string | null;
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
}
