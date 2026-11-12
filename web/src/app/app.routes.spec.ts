import { routes } from './app.routes';
import { ownerGuard } from './core/auth/owner.guard';

describe('app routes', () => {
  const shell = routes.find((route) => route.path === '' && route.children);

  it('serves the credit packs page inside the owner-guarded shell', async () => {
    expect(shell?.canActivate).toContain(ownerGuard);
    const creditPacks = shell?.children?.find((route) => route.path === 'credit-packs');
    expect(creditPacks?.loadChildren).toBeDefined();

    const children = (await (creditPacks!.loadChildren as () => Promise<unknown>)()) as {
      default: { path: string }[];
    };
    expect(children.default.map((route) => route.path)).toEqual(['']);
  });

  it('serves the blocks page of every court inside the owner-guarded shell', async () => {
    const blocks = shell?.children?.find((route) => route.path === 'blocks');
    expect(blocks?.loadComponent).toBeDefined();

    const component = await (blocks!.loadComponent as () => Promise<unknown>)();
    const { BlocksPage } = await import('./features/courtblock/pages/blocks.page');
    expect(component).toBe(BlocksPage);
  });

  it('serves the Horarios matrix and sends the old per-court schedule url to it', async () => {
    const schedules = shell?.children?.find((route) => route.path === 'schedules');
    const component = await (schedules!.loadComponent as () => Promise<unknown>)();
    const { ScheduleMatrixPage } = await import('./features/schedules/pages/schedule-matrix.page');
    expect(component).toBe(ScheduleMatrixPage);

    const old = shell?.children?.find((route) => route.path === 'courts/:courtId/schedule');
    expect(old?.redirectTo).toBe('/schedules');
  });

  it('keeps the Ocupación route, now serving the occupancy of every court', async () => {
    const availability = shell?.children?.find((route) => route.path === 'availability');
    const children = (await (availability!.loadChildren as () => Promise<unknown>)()) as {
      default: { loadComponent: () => Promise<unknown> }[];
    };
    const { OccupancyPage } = await import('./features/occupancy/pages/occupancy.page');

    expect(await children.default[0].loadComponent()).toBe(OccupancyPage);
  });
});
