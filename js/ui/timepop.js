// Sun or moon button: opens the time of day slider in a small popover
export function setupTimePopover(button, popover) {
  function setOpen(open) {
    popover.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) popover.querySelector('input').focus();
  }
  button.addEventListener('click', () => setOpen(popover.hidden));
  // A press anywhere else or Escape closes it
  document.addEventListener('pointerdown', (event) => {
    if (!popover.hidden && !popover.contains(event.target) && !button.contains(event.target)) setOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || popover.hidden) return;
    setOpen(false);
    button.focus();
  });
  return { close: () => setOpen(false) };
}
