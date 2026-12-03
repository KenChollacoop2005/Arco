const TOAST_MS = 4200; // time a message stays up

const NOTE_MS = 3000; // a bottom note stays this long, then fades

let hideTimer = 0;
let noteTimer = 0;

// Short note at the bottom of the screen that fades on its own
export function showNote(text) {
  const note = document.querySelector('#bottomNote');
  if (!note) return;
  note.textContent = text;
  note.hidden = false;
  note.classList.remove('is-fading');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => note.classList.add('is-fading'), NOTE_MS);
}

export function showToast(text) {
  const toast = document.querySelector('#toast');
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    toast.hidden = true;
  }, TOAST_MS);
}
