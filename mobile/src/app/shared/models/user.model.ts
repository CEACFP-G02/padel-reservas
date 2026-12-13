import { Club } from './club.model';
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

/** `GET /auth/me`: the user and the active clubs they belong to. */
export interface CurrentUser extends User {
  clubs: Club[];
}
