// Screen switching: targets and steps, pure

export const SCREENS = ['title', 'daily', 'infinite', 'sandbox', 'arcology', 'collection', 'howto', 'tutorial']; // screens the title and tabs reach
export const ACCOUNT_SCREENS = ['arcology', 'collection']; // screens that need a signed in player

// What a screen shows; overlays keep the game under them
export function screenTarget(screen, { signedIn = false, under = null } = {}) {
  const over = { mode: under ? under.mode : null, world: under ? under.world : null, kind: under ? under.kind : null };
  if (screen === 'title') return { ...over, title: true, lessons: false, lesson: false, signIn: false };
  if (screen === 'howto') return { ...over, title: !!(under && under.title), lessons: true, lesson: false, signIn: false };
  if (screen === 'tutorial') return { mode: 'puzzle', world: 'tutorial', kind: over.kind, title: false, lessons: false, lesson: true, signIn: false };
  if (ACCOUNT_SCREENS.includes(screen) && !signedIn) return { ...over, title: !!(under && under.title), lessons: false, lesson: false, signIn: true };
  if (screen === 'daily' || screen === 'infinite') return { mode: 'puzzle', world: screen, kind: screen, title: false, lessons: false, lesson: false, signIn: false };
  if (screen === 'sandbox') return { mode: 'generate', world: 'sandbox', kind: over.kind, title: false, lessons: false, lesson: false, signIn: false };
  if (screen === 'arcology') return { mode: 'arcology', world: 'arcology', kind: over.kind, title: false, lessons: false, lesson: false, signIn: false };
  return { mode: 'collection', world: over.world, kind: over.kind, title: false, lessons: false, lesson: false, signIn: false };
}

// Steps to a screen, the old screen unloaded first
export function screenSteps(now, screen, { signedIn = false } = {}) {
  const steps = [];
  if (now.lesson && screen !== 'tutorial') steps.push(['stopLesson']);
  if (now.lessons && screen !== 'howto') steps.push(['closeLessons']);
  if (now.signIn) steps.push(['closeSignIn']);
  if (screen === 'title') return [...steps, ['showTitle']];
  if (screen === 'howto') return [...steps, ['openLessons', now.title ? 'menu' : 'puzzle']];
  if (screen === 'tutorial') return [...steps, ['startLesson', now.title ? 'menu' : 'puzzle']];
  if (ACCOUNT_SCREENS.includes(screen) && !signedIn) return [...steps, ['openSignIn', screen]];
  steps.push(['hideTitle']);
  if (screen === 'daily' || screen === 'infinite') steps.push(['kind', screen], ['mode', 'puzzle']);
  else steps.push(['mode', screen === 'sandbox' ? 'generate' : screen]);
  return steps;
}

// Runs every listener even when one throws
export function runListeners(listeners, value) {
  const errors = [];
  for (const listener of listeners) {
    try {
      listener(value);
    } catch (error) {
      errors.push(error);
    }
  }
  return errors;
}

// True when a held Daily is not today's
export const staleDaily = (game, today) => !!game && !!game.date && game.date !== today;

// Quiet and shown loads share one read; a shown load always runs its show step
export function sharedLoad(read, showStep) {
  let reading = null;
  let showing = null;
  const quiet = () => {
    if (!reading) reading = Promise.resolve().then(read).finally(() => { reading = null; });
    return reading;
  };
  const shown = () => {
    if (!showing) showing = quiet().then((ok) => (ok ? showStep() : ok)).finally(() => { showing = null; });
    return showing;
  };
  return { quiet, shown };
}
