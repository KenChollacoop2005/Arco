// Quick still click: released within ms and moved no further than slop pixels
export function quickClick(start, end, now, ms, slop) {
  if (!start) return false;
  return now - start.time <= ms && Math.hypot(end[0] - start.x, end[1] - start.y) <= slop;
}
