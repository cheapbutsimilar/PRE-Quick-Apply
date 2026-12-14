import type { Transition } from 'framer-motion';

/** Crisp, short tweens — tool UI, not a marketing page. */
export const ease = {
  fast: { duration: 0.08, ease: [0.2, 0, 0, 1] } satisfies Transition,
  base: { duration: 0.14, ease: [0.2, 0, 0, 1] } satisfies Transition,
};

export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: ease.fast },
};
