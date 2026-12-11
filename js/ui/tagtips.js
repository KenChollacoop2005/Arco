const TIP_GAP_PX = 6; // space between a tag and its tip
const TIP_EDGE_PX = 8; // tips stay this far inside the window

// One hover tip for every tag carrying data-tip, outside any scrolling column
export function setupTagTips() {
  const tip = document.createElement('div');
  tip.className = 'tag-tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.append(tip);
  let owner = null;
  const show = (target) => {
    owner = target;
    tip.textContent = target.dataset.tip;
    tip.hidden = false;
    const box = target.getBoundingClientRect();
    const width = tip.offsetWidth;
    const left = Math.min(window.innerWidth - width - TIP_EDGE_PX, Math.max(TIP_EDGE_PX, box.left + box.width / 2 - width / 2));
    const below = box.bottom + TIP_GAP_PX;
    const top = below + tip.offsetHeight > window.innerHeight - TIP_EDGE_PX ? box.top - TIP_GAP_PX - tip.offsetHeight : below;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  };
  const hide = () => {
    owner = null;
    tip.hidden = true;
  };
  const tagOf = (event) => (event.target.closest ? event.target.closest('[data-tip].has-tip') : null);
  document.addEventListener('pointerover', (event) => {
    const tag = tagOf(event);
    if (tag && tag !== owner) show(tag);
    else if (!tag && owner) hide();
  });
  document.addEventListener('focusin', (event) => {
    const tag = tagOf(event);
    if (tag) show(tag);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide, true);
  return { hide };
}

// Marks an element as a tag with a short tip
export function withTip(element, text) {
  element.classList.add('has-tip');
  element.dataset.tip = text;
  element.removeAttribute('title');
  return element;
}
