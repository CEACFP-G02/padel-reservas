import { AbstractControl, ValidationErrors } from '@angular/forms';

/** The rules of PATCH /auth/me (docs/api.md, "Update own profile"), checked on the trimmed values. */
export const NAME_ERROR = 'El nombre debe tener entre 2 y 80 caracteres.';
export const PHONE_ERROR = 'Teléfono no válido. Ej.: 600111222 o +34600111222.';

/** E.164 (`+` and 8–15 digits) or a Spanish 9-digit number starting with 6–9. */
const PHONE = /^(\+[1-9]\d{7,14}|[6-9]\d{8})$/;

export function nameRule(control: AbstractControl<string>): ValidationErrors | null {
  const length = control.value.trim().length;
  return length >= 2 && length <= 80 ? null : { name: true };
}

/** Empty means no phone. */
export function phoneRule(control: AbstractControl<string>): ValidationErrors | null {
  const phone = control.value.trim();
  return phone === '' || PHONE.test(phone) ? null : { phone: true };
}
