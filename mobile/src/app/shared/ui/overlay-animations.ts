import { Animation, AnimationBuilder, createAnimation } from '@ionic/angular';

/** Same feel as the web panel's dialogs: a clearly visible fade with a slight lift and scale. */
export const OVERLAY_ANIMATION_MS = 250;

const SHOWN = 'translateY(0) scale(1)';
const BEFORE_ENTER = 'translateY(24px) scale(0.92)';
const AFTER_LEAVE = 'translateY(16px) scale(0.95)';

export const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** ion-modal renders its backdrop and wrapper in a shadow root; ion-alert is scoped. */
const parts = (baseEl: HTMLElement, wrapperSelector: string) => {
  const root = baseEl.shadowRoot ?? baseEl;
  return { backdrop: root.querySelector('ion-backdrop'), wrapper: root.querySelector(wrapperSelector) };
};

function enter(baseEl: HTMLElement, wrapperSelector: string): Animation {
  const { backdrop, wrapper } = parts(baseEl, wrapperSelector);
  const backdropAnimation = createAnimation()
    .addElement(backdrop!)
    .fromTo('opacity', 0.01, 'var(--backdrop-opacity)')
    .beforeStyles({ 'pointer-events': 'none' })
    .afterClearStyles(['pointer-events']);
  const wrapperAnimation = createAnimation().addElement(wrapper!);
  wrapperAnimation.keyframes(
    prefersReducedMotion()
      ? [
          { offset: 0, opacity: 0.01 },
          { offset: 1, opacity: 1 },
        ]
      : [
          { offset: 0, opacity: 0.01, transform: BEFORE_ENTER },
          { offset: 1, opacity: 1, transform: SHOWN },
        ],
  );
  return createAnimation()
    .addElement(baseEl)
    .easing('cubic-bezier(0.2, 0, 0, 1)')
    .duration(OVERLAY_ANIMATION_MS)
    .addAnimation([backdropAnimation, wrapperAnimation]);
}

function leave(baseEl: HTMLElement, wrapperSelector: string): Animation {
  const { backdrop, wrapper } = parts(baseEl, wrapperSelector);
  const backdropAnimation = createAnimation().addElement(backdrop!).fromTo('opacity', 'var(--backdrop-opacity)', 0);
  const wrapperAnimation = createAnimation().addElement(wrapper!);
  wrapperAnimation.keyframes(
    prefersReducedMotion()
      ? [
          { offset: 0, opacity: 0.99 },
          { offset: 1, opacity: 0 },
        ]
      : [
          { offset: 0, opacity: 0.99, transform: SHOWN },
          { offset: 1, opacity: 0, transform: AFTER_LEAVE },
        ],
  );
  return createAnimation()
    .addElement(baseEl)
    .easing('ease-in')
    .duration(OVERLAY_ANIMATION_MS)
    .addAnimation([backdropAnimation, wrapperAnimation]);
}

export const modalEnterAnimation: AnimationBuilder = (baseEl: HTMLElement) => enter(baseEl, '.modal-wrapper');
export const modalLeaveAnimation: AnimationBuilder = (baseEl: HTMLElement) => leave(baseEl, '.modal-wrapper');
export const alertEnterAnimation: AnimationBuilder = (baseEl: HTMLElement) => enter(baseEl, '.alert-wrapper');
export const alertLeaveAnimation: AnimationBuilder = (baseEl: HTMLElement) => leave(baseEl, '.alert-wrapper');

/** Ionic config entries: every modal (the booking confirmation included) and alert of the app uses them. */
export const overlayAnimations = {
  modalEnter: modalEnterAnimation,
  modalLeave: modalLeaveAnimation,
  alertEnter: alertEnterAnimation,
  alertLeave: alertLeaveAnimation,
};
