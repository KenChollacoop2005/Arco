import { AVATAR_GREY, AVATAR_HEIGHT_M } from '../config.js';
import { makeFigure, figureOf } from './figure.js';

export const PLAIN_PEG_KEY = 'plain-peg'; // portrait cache key of the default avatar

// Grey peg: average proportions, no feature, nothing carried
export const PLAIN_PEG_PARAMS = { height: AVATAR_HEIGHT_M, profile: 'straight', build: 'medium', headSize: 1, accent: AVATAR_GREY, bottom: AVATAR_GREY, feature: 'none', accessory: 'none', item: AVATAR_GREY, pattern: null, side: 1 };

// Figure and cache key of an account avatar: a saved resident, or the grey peg
export function avatarFigure(avatar) {
  if (avatar && Number.isInteger(avatar.looks)) return { key: `looks-${avatar.looks}`, figure: makeFigure(avatar.looks) };
  return { key: PLAIN_PEG_KEY, figure: figureOf(PLAIN_PEG_PARAMS) };
}
