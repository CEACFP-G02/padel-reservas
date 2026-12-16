import { Provider } from '@angular/core';
import { MAT_DIALOG_DEFAULT_OPTIONS, MatDialog, MatDialogConfig } from '@angular/material/dialog';

/** Panel class of every dialog; styles.scss animates it (fade + slight lift and scale). */
export const APP_DIALOG_CLASS = 'app-dialog';
export const DIALOG_ANIMATION_MS = 250;

/**
 * A MatDialog whose dialogs all get the shared panel class and a clearly visible open/close animation. Meant
 * for the (lazy) shell's component providers, so every page and modal of the panel uses it while the dialog
 * code stays out of the initial bundle.
 */
export function provideDialogDefaults(): Provider[] {
  return [
    MatDialog,
    {
      provide: MAT_DIALOG_DEFAULT_OPTIONS,
      useValue: {
        ...new MatDialogConfig(),
        panelClass: APP_DIALOG_CLASS,
        enterAnimationDuration: DIALOG_ANIMATION_MS,
        exitAnimationDuration: DIALOG_ANIMATION_MS,
      } satisfies MatDialogConfig,
    },
  ];
}
