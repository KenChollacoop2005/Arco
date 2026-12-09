// Name pins over homes in the Arcology: who lives where at a glance
// hooks: stage (element the layer sits in), spots() -> [{id, point}], nameOf(id), rarityOf(id), toScreen(point) -> [x, y] in stage px or null, shown()
export function setupResidentPins(hooks) {
  const layer = document.createElement('div');
  layer.className = 'resident-pins';
  layer.setAttribute('aria-hidden', 'true');
  hooks.stage.append(layer);
  const tags = new Map();

  function render() {
    const spots = hooks.shown() ? hooks.spots() : [];
    layer.hidden = spots.length === 0;
    const seen = new Set();
    for (const spot of spots) {
      const at = hooks.toScreen(spot.point);
      if (!at) continue;
      seen.add(spot.id);
      let tag = tags.get(spot.id);
      if (!tag) {
        tag = document.createElement('span');
        tag.className = 'resident-pin';
        tags.set(spot.id, tag);
        layer.append(tag);
      }
      tag.textContent = hooks.nameOf(spot.id);
      tag.dataset.rarity = hooks.rarityOf(spot.id);
      tag.style.transform = `translate(${Math.round(at[0])}px, ${Math.round(at[1])}px)`;
    }
    for (const [id, tag] of tags) {
      if (seen.has(id)) continue;
      tag.remove();
      tags.delete(id);
    }
  }

  return { render };
}
