import { TestBed } from '@angular/core/testing';

import { BRAND_MARK_PATHS, BrandMarkComponent } from './brand-mark.component';

describe('BrandMarkComponent', () => {
  function render(size?: number) {
    TestBed.configureTestingModule({ imports: [BrandMarkComponent] });
    const fixture = TestBed.createComponent(BrandMarkComponent);
    if (size !== undefined) {
      fixture.componentRef.setInput('size', size);
    }
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('svg') as SVGSVGElement;
  }

  it('renders the login logo mark (the tennis ball) inline, in the current colour', () => {
    const svg = render();

    expect(svg.getAttribute('viewBox')).toBe('0 0 512 512');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelector('circle')?.getAttribute('r')).toBe('208');
    expect(svg.querySelector('path')?.getAttribute('d')).toBe(BRAND_MARK_PATHS.seams);
    expect(svg.querySelector('g')?.getAttribute('stroke')).toBe('currentColor');
  });

  it('is 24px by default', () => {
    expect(render().getAttribute('width')).toBe('24');
  });

  it('takes the given size', () => {
    const big = render(64);
    expect(big.getAttribute('width')).toBe('64');
    expect(big.getAttribute('height')).toBe('64');
  });
});
