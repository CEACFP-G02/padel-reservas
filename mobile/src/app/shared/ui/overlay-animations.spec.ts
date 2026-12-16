import { Animation } from '@ionic/angular';

import {
  OVERLAY_ANIMATION_MS,
  alertEnterAnimation,
  alertLeaveAnimation,
  modalEnterAnimation,
  modalLeaveAnimation,
  overlayAnimations,
} from './overlay-animations';

describe('overlay animations', () => {
  const realMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });

  function reducedMotion(matches: boolean) {
    window.matchMedia = vi.fn((query: string) => ({ matches: matches && query.includes('reduce'), media: query }) as MediaQueryList);
  }

  /** An ion-modal: backdrop and wrapper live in its shadow root. */
  function modal(): HTMLElement {
    const el = document.createElement('div');
    const root = el.attachShadow({ mode: 'open' });
    root.innerHTML = '<ion-backdrop></ion-backdrop><div class="modal-wrapper"></div>';
    return el;
  }

  /** An ion-alert: scoped, no shadow root. */
  function alert(): HTMLElement {
    const el = document.createElement('div');
    el.innerHTML = '<ion-backdrop></ion-backdrop><div class="alert-wrapper"></div>';
    return el;
  }

  const child = (animation: Animation, selector: string) =>
    animation.childAnimations.find((a) => a.elements.some((el) => el.matches(selector)))!;
  const frames = (animation: Animation, property: string) =>
    animation.getKeyframes().map((frame) => frame[property]);

  it('lasts a clearly visible 250 ms', () => {
    reducedMotion(false);
    expect(OVERLAY_ANIMATION_MS).toBe(250);
    for (const build of [modalEnterAnimation, modalLeaveAnimation]) {
      expect(build(modal()).getDuration()).toBe(250);
    }
    for (const build of [alertEnterAnimation, alertLeaveAnimation]) {
      expect(build(alert()).getDuration()).toBe(250);
    }
  });

  it('fades a modal in while lifting and growing it slightly, with its backdrop', () => {
    reducedMotion(false);
    const animation = modalEnterAnimation(modal());

    const wrapper = child(animation, '.modal-wrapper');
    expect(frames(wrapper, 'opacity')).toEqual([0.01, 1]);
    expect(frames(wrapper, 'transform')).toEqual(['translateY(24px) scale(0.92)', 'translateY(0) scale(1)']);
    expect(frames(child(animation, 'ion-backdrop'), 'opacity')).toEqual([0.01, 'var(--backdrop-opacity)']);
  });

  it('fades a modal out while sinking and shrinking it slightly, with its backdrop', () => {
    reducedMotion(false);
    const animation = modalLeaveAnimation(modal());

    const wrapper = child(animation, '.modal-wrapper');
    expect(frames(wrapper, 'opacity')).toEqual([0.99, 0]);
    expect(frames(wrapper, 'transform')).toEqual(['translateY(0) scale(1)', 'translateY(16px) scale(0.95)']);
    expect(frames(child(animation, 'ion-backdrop'), 'opacity')).toEqual(['var(--backdrop-opacity)', 0]);
  });

  it('animates alerts the same way', () => {
    reducedMotion(false);

    const enter = child(alertEnterAnimation(alert()), '.alert-wrapper');
    const leave = child(alertLeaveAnimation(alert()), '.alert-wrapper');

    expect(frames(enter, 'opacity')).toEqual([0.01, 1]);
    expect(frames(enter, 'transform')).toEqual(['translateY(24px) scale(0.92)', 'translateY(0) scale(1)']);
    expect(frames(leave, 'opacity')).toEqual([0.99, 0]);
  });

  it('only fades, without moving or scaling, when the user prefers reduced motion', () => {
    reducedMotion(true);

    for (const animation of [modalEnterAnimation(modal()), modalLeaveAnimation(modal())]) {
      const wrapper = child(animation, '.modal-wrapper');
      expect(frames(wrapper, 'transform')).toEqual([undefined, undefined]);
      expect(frames(wrapper, 'opacity')).toHaveLength(2);
    }
    expect(frames(child(alertEnterAnimation(alert()), '.alert-wrapper'), 'transform')).toEqual([undefined, undefined]);
  });

  it('is the Ionic config for every modal and alert', () => {
    expect(overlayAnimations).toEqual({
      modalEnter: modalEnterAnimation,
      modalLeave: modalLeaveAnimation,
      alertEnter: alertEnterAnimation,
      alertLeave: alertLeaveAnimation,
    });
  });
});
