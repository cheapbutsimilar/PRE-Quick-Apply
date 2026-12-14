import type { Transition } from 'framer-motion';

/** beUI-style spring presets. */
export const spring = {
  snappy: { type: 'spring', stiffness: 560, damping: 38, mass: 0.7 } satisfies Transition,
  smooth: { type: 'spring', stiffness: 320, damping: 32, mass: 0.9 } satisfies Transition,
  bouncy: { type: 'spring', stiffness: 420, damping: 22, mass: 0.8 } satisfies Transition,
  layout: { type: 'spring', stiffness: 500, damping: 40, mass: 0.6 } satisfies Transition,
};

export const fadeUp = {
  initial: { opacity: 0, y: 8, filter: 'blur(4px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: { opacity: 0, y: -6, filter: 'blur(4px)', transition: { duration: 0.08 } },
};
