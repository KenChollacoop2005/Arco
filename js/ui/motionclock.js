// Clock for the reward moments: rate 1 in play; the animation debug page slows or speeds it
export const motion = { rate: 1 };

// A timer on the reward clock
export const later = (callback, ms) => setTimeout(callback, ms / motion.rate);

// A pause on the reward clock
export const pause = (ms) => new Promise((resolve) => later(resolve, ms));
