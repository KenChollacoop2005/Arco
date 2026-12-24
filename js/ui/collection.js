import { rasterThumb, detailAzimuth } from '../core/thumb.js';
import { variantKey } from '../core/grid.js';
import { basicSourceId } from '../core/fx.js';
import { doorView } from '../core/homelooks.js';
import { COPY } from './copy.js';
import { showToast } from './toast.js';
import { download } from './exportpanel.js';
import { readSetting, writeSetting } from './legend.js';

const THUMB_PX = 96; // thumbnail edge in pixels
const FILE_NAME = 'arco-collection.json'; // export file name
const THUMB_VIEW_KEY = 'arco.thumbView'; // which thumbnail view saved pictures use
const THUMB_VIEW_VERSION = '7'; // 7: utility looks by outline
const THUMB_TURNS_DEG = { solararray: 180 }; // basic pieces drawn from the other side, so panels face the viewer

// Picture of a cached part as a PNG data URL
export function makeThumb(part, variant = null) {
  try {
    const { position, color } = part.geometry.attributes;
    const index = part.geometry.index.array;
    const view = { azimuth: doorView(variant) ?? detailAzimuth(position.array, index, color.array) + (THUMB_TURNS_DEG[basicSourceId(variant)] || 0) };
    const pixels = rasterThumb(position.array, index, color.array, THUMB_PX, { view });
    const canvas = document.createElement('canvas');
    canvas.width = THUMB_PX;
    canvas.height = THUMB_PX;
    canvas.getContext('2d').putImageData(new ImageData(pixels, THUMB_PX, THUMB_PX), 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

export function setupCollection(collection) {
  const query = (selector) => document.querySelector(selector);
  const fileInput = query('#collectionFile');
  const listeners = [];

  // Listeners redraw the Build drawer and the Collection page
  function render() {
    fillThumbs();
    const entries = collection.list();
    query('#collectionExport').disabled = entries.length === 0;
    for (const listener of listeners) listener(entries);
  }

  function remove(key) {
    const result = collection.remove(key);
    if (!result.stored) showToast(COPY.collectionFull);
    render();
  }

  function save(instance, part) {
    const result = collection.add(instance, part ? makeThumb(part) : '', Date.now());
    if (!result.ok) return;
    showToast(result.full ? COPY.collectionCapped : !result.added ? COPY.savedAlready : result.stored ? COPY.saved : COPY.collectionFull);
    render();
  }

  query('#collectionExport').addEventListener('click', () => {
    download({ name: FILE_NAME, bytes: collection.toJson() });
  });
  query('#collectionImport').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    let result = { ok: false };
    try {
      result = collection.merge(await file.text());
    } catch {
      result = { ok: false };
    }
    if (!result.ok) showToast(COPY.collectionBadFile);
    else showToast(result.stored ? `${result.added} ${COPY.collectionImported}` : COPY.collectionFull);
    render();
  });

  // Cards saved without a picture get one once their part is built
  let moduleView = null;
  const asked = new Set();
  // Pictures from the old fixed view are redrawn once
  let stale = readSetting(THUMB_VIEW_KEY, '') !== THUMB_VIEW_VERSION;
  function fillThumbs() {
    if (!moduleView) return;
    const pending = [];
    for (const entry of collection.list()) {
      if ((entry.thumb && !stale) || asked.has(entry.key)) continue;
      asked.add(entry.key);
      pending.push(moduleView.prepare([entry.variant]).then(() => {
        const part = moduleView.partOf(variantKey(entry.variant));
        const thumb = part ? makeThumb(part) : '';
        if (!thumb) return;
        collection.setThumb(entry.key, thumb);
        render();
      }, () => {}));
    }
    if (!stale) return;
    stale = false;
    Promise.all(pending).then(() => writeSetting(THUMB_VIEW_KEY, THUMB_VIEW_VERSION));
  }

  collection.load();
  render();
  return {
    // The module view builds parts for cards that lack a picture
    useParts(view) {
      moduleView = view;
      fillThumbs();
    },
    save,
    remove,
    render,
    onChange(listener) {
      listeners.push(listener);
      listener(collection.list());
    },
  };
}
