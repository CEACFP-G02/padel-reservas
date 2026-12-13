import { PageRequest } from './common';
import { Role } from './enums';

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
}

/** A client as the owner manages it (`/users`). `active: false` = removed but kept for its bookings. */
export interface Client {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  active: boolean;
}

export interface CreateClientRequest {
  name: string;
  email: string;
  password: string;
  phone?: string | null;
}

/**
 * What `POST /users` answered: `201` for a new account, `200` when the email already had one, which is added to
 * the active club unchanged (the name, phone and password sent are ignored; it may be inactive).
 */
export interface CreatedClient {
  client: Client;
  existingAccount: boolean;
}

/** PATCH: only the fields that change; `phone: ''` clears it, `active: true` reactivates. */
export type UpdateClientRequest = Partial<Pick<Client, 'name' | 'email' | 'phone' | 'active'>>;

export interface ClientQuery extends PageRequest {
  search?: string;
}
