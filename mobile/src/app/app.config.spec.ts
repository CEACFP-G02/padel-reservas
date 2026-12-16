import { ionicConfig } from './app.config';
import { overlayAnimations } from './shared/ui/overlay-animations';

describe('ionicConfig', () => {
  it('gives every modal and alert the shared fade animation', () => {
    expect(ionicConfig).toEqual(expect.objectContaining(overlayAnimations));
  });

  it('keeps signal inputs for modal componentProps', () => {
    expect(ionicConfig.useSetInputAPI).toBe(true);
  });
});
