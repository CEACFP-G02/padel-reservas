import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The brand mark: the tennis ball of the login logo (the mobile login logo: Ionicons `tennisball-outline`, docs/brand/logo-mark.svg),
 * inline so it takes `currentColor` and needs no icon registry.
 */
export const BRAND_MARK_PATHS = {
  seams:
    'M461.43 271.44c-5.09.37-8.24.56-13.43.56-114.88 0-208-93.12-208-208 0-5.37.2-8.69.6-14M49.65 240.56S58.84 240 64 240c114.88 0 208 93.12 208 208 0 5.38-.61 14-.61 14',
} as const;

@Component({
  selector: 'app-brand-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      aria-hidden="true"
      focusable="false"
      [attr.width]="size()"
      [attr.height]="size()"
    >
      <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32">
        <circle cx="256" cy="256" r="208" />
        <path [attr.d]="paths.seams" />
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      line-height: 0;
    }
  `,
})
export class BrandMarkComponent {
  /** Width and height in px. */
  readonly size = input(24);
  protected readonly paths = BRAND_MARK_PATHS;
}
