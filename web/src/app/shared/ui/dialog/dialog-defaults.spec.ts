import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DEFAULT_OPTIONS, MatDialog, MatDialogConfig } from '@angular/material/dialog';

import { APP_DIALOG_CLASS, DIALOG_ANIMATION_MS, provideDialogDefaults } from './dialog-defaults';

describe('provideDialogDefaults', () => {
  it('gives every dialog the shared animated panel class and a 250 ms open/close animation', () => {
    TestBed.configureTestingModule({ providers: [provideDialogDefaults()] });

    const options = TestBed.inject(MAT_DIALOG_DEFAULT_OPTIONS);

    expect(APP_DIALOG_CLASS).toBe('app-dialog');
    expect(DIALOG_ANIMATION_MS).toBe(250);
    expect(options).toEqual(
      expect.objectContaining({
        panelClass: 'app-dialog',
        enterAnimationDuration: 250,
        exitAnimationDuration: 250,
      }),
    );
    // Keeps Material's own defaults (focus, backdrop…).
    expect(options.autoFocus).toBe(new MatDialogConfig().autoFocus);
    expect(options.hasBackdrop).toBe(true);
    expect(TestBed.inject(MatDialog)).toBeInstanceOf(MatDialog);
  });
});
