import { Role } from './enums';

export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
}
