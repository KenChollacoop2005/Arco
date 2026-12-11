import { easternMidnightAfter, countdownText } from '../core/daily.js';

const CLOCK_TICK_MS = 1000; // countdown redraw step

// Live countdown to the next Daily; onEnd runs once when it reaches zero
export function createDailyClock({ onTick, onEnd }) {
  let timer = 0;
  let target = 0;
  const tick = () => {
    const left = target - Date.now();
    if (left <= 0) {
      stop();
      setTimeout(onEnd, 0);
      return;
    }
    onTick(countdownText(left));
  };
  function start() {
    target = easternMidnightAfter(new Date());
    if (!timer) timer = setInterval(tick, CLOCK_TICK_MS);
    tick();
  }
  function stop() {
    clearInterval(timer);
    timer = 0;
  }
  return { start, stop, running: () => !!timer };
}
