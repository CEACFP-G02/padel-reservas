import { navItems } from './nav-items';

const labels = (url: string) => navItems(url).map((item) => item.label);
const active = (url: string) =>
  navItems(url)
    .filter((item) => item.active)
    .map((item) => item.label);
const linkOf = (url: string, label: string) =>
  navItems(url).find((item) => item.label === label)?.link;

describe('navItems', () => {
  it('lists the admin sections in order', () => {
    expect(labels('/dashboard')).toEqual([
      'Dashboard',
      'Pistas',
      'Horarios',
      'Ocupación',
      'Clientes',
      'Bloqueos',
      'Reservas',
      'Packs de crédito',
      'Clubes',
    ]);
  });

  it('highlights the section of the current url, ignoring query and fragment', () => {
    expect(active('/dashboard')).toEqual(['Dashboard']);
    expect(active('/clients/7?tab=1')).toEqual(['Clientes']);
    expect(active('/bookings/3#x')).toEqual(['Reservas']);
    expect(active('/availability')).toEqual(['Ocupación']);
    expect(active('/credit-packs')).toEqual(['Packs de crédito']);
    expect(active('/blocks')).toEqual(['Bloqueos']);
    expect(active('/schedules')).toEqual(['Horarios']);
    expect(active('/clubs')).toEqual(['Clubes']);
  });

  it('links Clubes to the club management page', () => {
    expect(linkOf('/dashboard', 'Clubes')).toBe('/clubs');
  });

  it('highlights Pistas on the court list and a court detail only', () => {
    expect(active('/courts')).toEqual(['Pistas']);
    expect(active('/courts/4')).toEqual(['Pistas']);
    expect(active('/courts/4/blocks')).toEqual(['Bloqueos']);
  });

  it('links Packs de crédito to its page', () => {
    expect(linkOf('/dashboard', 'Packs de crédito')).toBe('/credit-packs');
  });

  it('always links Horarios to the weekly matrix of every court', () => {
    for (const url of ['/dashboard', '/courts', '/courts/4', '/courts/4/blocks']) {
      expect(linkOf(url, 'Horarios')).toBe('/schedules');
    }
  });

  it('always links Bloqueos to the blocks page of every court', () => {
    for (const url of ['/dashboard', '/courts', '/courts/4', '/courts/4/blocks']) {
      expect(linkOf(url, 'Bloqueos')).toBe('/blocks');
    }
  });

  it('does not highlight a section on a prefix that is not a path segment', () => {
    expect(active('/courtsx')).toEqual([]);
  });
});
