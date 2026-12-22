// Tutorial pace: camera eases, demo length and the gap between boxes, kept free of the DOM
import { CAMERA_AZIMUTH_DEG, CAMERA_ELEVATION_DEG, TUTOR_READ } from '../config.js';

export const CAMERA_EASE_MS = [600, 900]; // a scripted camera move eases this long, short turn to long
export const CAMERA_FULL_TURN_DEG = 90; // a turn this wide or more takes the longest ease
export const DEMO_MOVE_MS = [600, 800]; // a ghost cursor move takes this long, short hop to long
export const DEMO_MOVE_FULL_PX = 900; // a move this long or more takes the longest time
export const DEMO_FADE_IN_MS = 150; // the ghost cursor fades in this long at the screen centre
export const STEP_GAP_MS = 250; // a new box is fully in this long after its step starts showing
export const DONE_PAUSE_MS = 1200; // a finished hands-on step stays green this long before moving on
export const READ_BASE_MS = TUTOR_READ.baseMs; // a read-only step's time before its text
export const READ_MS_PER_CHAR = TUTOR_READ.msPerChar; // reading time per character of box text
export const READ_MIN_MS = TUTOR_READ.minMs; // shortest a read-only step stays up
export const READ_MAX_MS = TUTOR_READ.maxMs; // longest a read-only step stays up
export const COMFY_FACTOR = 1.5; // comfy reading multiplies a read-only step's time
export const PORT_READ_FACTOR = 1.5; // port card steps stay up this much longer
export const LONG_READ_FACTOR = 1.3; // read-only text of more than LONG_READ_SENTENCES stays up this much longer
export const LONG_READ_SENTENCES = 2; // sentences before a step counts as long

// Time a read-only step stays up for its text; the one timing formula
export function readTime(text, comfy = false) {
  const base = Math.min(READ_MAX_MS, Math.max(READ_MIN_MS, READ_BASE_MS + (text || '').length * READ_MS_PER_CHAR));
  return comfy ? Math.round(base * COMFY_FACTOR) : base;
}

const radians = (degrees) => (degrees * Math.PI) / 180;

// View direction for an azimuth and elevation, the camera's own formula
export function viewDirection(azimuthDeg = CAMERA_AZIMUTH_DEG, elevationDeg = CAMERA_ELEVATION_DEG) {
  const azimuth = radians(azimuthDeg);
  const elevation = radians(elevationDeg);
  return [Math.cos(elevation) * Math.sin(azimuth), -Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation)];
}

export const CAMERA_TOP_DEG = CAMERA_ELEVATION_DEG; // scripted views never look down more steeply than the game's view

// A view direction no steeper than the game's own view, same heading
export function clampDirection(direction, topDeg = CAMERA_TOP_DEG) {
  const [x, y, z] = direction;
  const length = Math.hypot(x, y, z) || 1;
  const top = radians(topDeg);
  if (z / length <= Math.sin(top) + 1e-9) return [x / length, y / length, z / length];
  const flat = Math.hypot(x, y);
  const heading = flat > 1e-6 ? [x / flat, y / flat] : viewDirection(CAMERA_AZIMUTH_DEG, 0).slice(0, 2);
  return [heading[0] * Math.cos(top), heading[1] * Math.cos(top), Math.sin(top)];
}

// A scripted camera pose held to the game's view pitch
export function clampPose(pose) {
  if (pose.direction) return { ...pose, direction: clampDirection(pose.direction) };
  return { ...pose, elevation: Math.min(pose.elevation ?? CAMERA_TOP_DEG, CAMERA_TOP_DEG) };
}

// Angle in degrees between two directions
export function turnDeg(from, to) {
  const length = (vector) => Math.hypot(...vector) || 1;
  const dot = from.reduce((sum, value, axis) => sum + value * to[axis], 0) / (length(from) * length(to));
  return (Math.acos(Math.min(1, Math.max(-1, dot))) * 180) / Math.PI;
}

// Ease time of a scripted camera move, by how far the view turns
export function cameraEaseMs(from, to) {
  const share = from && to ? Math.min(1, turnDeg(from, to) / CAMERA_FULL_TURN_DEG) : 0;
  return Math.round(CAMERA_EASE_MS[0] + (CAMERA_EASE_MS[1] - CAMERA_EASE_MS[0]) * share);
}

// Time of one ghost cursor move, by how far it goes on screen
export function demoMoveMs(distancePx) {
  const share = Math.min(1, Math.max(0, distancePx / DEMO_MOVE_FULL_PX));
  return Math.round(DEMO_MOVE_MS[0] + (DEMO_MOVE_MS[1] - DEMO_MOVE_MS[0]) * share);
}

// Share of the focus order left once a step has spent some of its gap settling
export const orderShare = (spentMs) => Math.min(1, Math.max(0, (STEP_GAP_MS - spentMs) / STEP_GAP_MS));
