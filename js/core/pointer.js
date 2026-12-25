// Quick still click: released within ms and moved no further than slop pixels
export function quickClick(start, end, now, ms, slop) {
  if (!start) return false;
  return now - start.time <= ms && Math.hypot(end[0] - start.x, end[1] - start.y) <= slop;
}

// A line point takes a click only when nothing drawn sits nearer, along its own sight line or under the pointer (Run M13)
// distance: eye to the line's centre; radius: the line's own thickness; hits: eye distances to the first drawn surface, null for none
export const lineInFront = (distance, radius, ...hits) => hits.every((hit) => hit === null || distance - radius <= hit + LINE_FRONT_EPS_MM);
const LINE_FRONT_EPS_MM = 0.05; // rounding slack on depth
