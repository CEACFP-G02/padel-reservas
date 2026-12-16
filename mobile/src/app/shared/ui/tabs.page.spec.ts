import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';

import { textOf } from '../../testing/text';
import { TabsPage } from './tabs.page';

describe('TabsPage', () => {
  it('the Reservar tab uses the brand mark', () => {
    TestBed.configureTestingModule({ imports: [TabsPage], providers: [provideRouter([]), provideIonicAngular()] });
    const fixture = TestBed.createComponent(TabsPage);
    fixture.detectChanges();

    const reservar = fixture.nativeElement.querySelector('ion-tab-button[tab="availability"]') as HTMLElement;
    expect(reservar.querySelector('app-brand-mark svg')).not.toBeNull();
    expect(reservar.querySelector('ion-icon')).toBeNull();
  });

  it('offers Reservar · Mis reservas · Monedero · Perfil', () => {
    TestBed.configureTestingModule({ imports: [TabsPage], providers: [provideRouter([]), provideIonicAngular()] });
    const fixture = TestBed.createComponent(TabsPage);
    fixture.detectChanges();

    const tabs = Array.from(fixture.nativeElement.querySelectorAll('ion-tab-button')) as HTMLElement[];
    expect(tabs.map((tab) => [tab.getAttribute('tab'), textOf(tab)])).toEqual([
      ['availability', 'Reservar'],
      ['bookings', 'Mis reservas'],
      ['wallet', 'Monedero'],
      ['profile', 'Perfil'],
    ]);
  });
});
