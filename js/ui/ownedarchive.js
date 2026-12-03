import { COPY } from './copy.js';
import { FAMILIES } from '../core/catalog.js';
import { pieceVariant, pieceRarity, quirkOf } from '../core/owned.js';
import { renderReward } from './rewardsheet.js';
import { rarityTag } from './residentcard.js';

const REVEAL_FIRM_MS = 900; // draft reveal: sketch firms up after this
const REVEAL_COLOUR_MS = 1800; // draft reveal: colour comes in after this
const REVEAL_STAMP_MS = 2600; // draft reveal: rarity stamp lands after this
const DATE_STYLE = { month: 'short', day: 'numeric', year: 'numeric' }; // Delivery arrival date

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
const countText = (count, cap) => (cap ? fill(COPY.sectionCount, { count, cap }) : '');
export const pieceName = (piece) => (FAMILIES[piece.family] ? FAMILIES[piece.family].label : piece.family);

// Owned piece card: family, rarity, footprint and any quirk
export function pieceCard(piece, onPress) {
  const card = node('li', 'card owned-card');
  card.dataset.rarity = pieceRarity(piece);
  card.dataset.id = String(piece.id);
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.append(node('strong', 'card-name', pieceName(piece)), rarityTag(pieceRarity(piece)), node('span', 'card-meta', fill(COPY.pieceFootprint, { fp: piece.fp })));
  const quirk = quirkOf(piece);
  if (quirk) card.append(node('span', 'card-meta', COPY.quirkNames[quirk] || quirk));
  card.addEventListener('click', () => onPress(piece));
  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onPress(piece);
  });
  return card;
}

// Owned residents' data, Deliveries, owned pieces, former residents and open offers, all from the server
// hooks: leaveResident() before a piece shows, changed() after new data
export function setupOwnedArchive(app, { api, archive, hooks }) {
  const query = (selector) => document.querySelector(selector);
  const stage = query('#showroomStage');
  const stamp = query('#revealStamp');
  const note = query('#ownedNote');
  const empty = () => ({ residents: [], former: [], pieces: [], deliveries: [], caps: null, reward: null });
  let state = empty();
  let shownPiece = null;
  let timers = [];

  function clearReveal() {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    delete stage.dataset.reveal;
    stamp.hidden = true;
  }

  function showPiece(piece) {
    clearReveal();
    hooks.leaveResident();
    shownPiece = piece.id;
    render();
    return archive.showPiece(pieceVariant(piece));
  }

  // Draft reveal: pencil sketch, firm lines, colour, then the rarity stamp
  async function reveal(piece) {
    clearReveal();
    hooks.leaveResident();
    shownPiece = piece.id;
    stage.dataset.reveal = 'sketch';
    await archive.showPiece(pieceVariant(piece));
    timers.push(setTimeout(() => (stage.dataset.reveal = 'firm'), REVEAL_FIRM_MS));
    timers.push(setTimeout(() => (stage.dataset.reveal = 'colour'), REVEAL_COLOUR_MS));
    timers.push(setTimeout(() => {
      stamp.textContent = COPY.rarityNames[pieceRarity(piece)] || pieceRarity(piece);
      stamp.dataset.rarity = pieceRarity(piece);
      stamp.hidden = false;
    }, REVEAL_STAMP_MS));
  }

  function deliveryCard(delivery) {
    const card = node('li', 'card owned-card delivery-card');
    card.dataset.id = String(delivery.id);
    const open = node('button', 'primary', COPY.deliveryOpen);
    open.type = 'button';
    const status = node('span', 'card-meta');
    status.setAttribute('role', 'status');
    open.addEventListener('click', async () => {
      open.disabled = true;
      status.textContent = COPY.deliveryOpening;
      const result = await api.openDelivery(delivery.id);
      if (!result.ok) {
        status.textContent = COPY.rewardErrors[result.error] || COPY.rewardErrors.server;
        open.disabled = false;
        return;
      }
      await load();
      reveal(result.data.piece);
    });
    card.append(node('strong', 'card-name', COPY.deliveryCard), node('span', 'card-meta', fill(COPY.deliveryArrived, { date: new Date(delivery.granted).toLocaleDateString('en-US', DATE_STYLE) })), open, status);
    return card;
  }

  function renderOffers() {
    const section = query('#ownedOffers');
    const reward = state.reward;
    const open = reward && !reward.picked && !reward.expired && reward.choices.length > 0;
    renderReward(section, open ? reward : null, {
      nameOf: (id) => (reward.residents.find((row) => row.id === id) || {}).name || id,
      onPick: async (choice) => {
        const result = await api.pickReward(reward.date, choice);
        if (result.ok) load();
        return result;
      },
    });
  }

  function render() {
    const caps = state.caps;
    note.hidden = !!api.user();
    note.textContent = api.user() ? '' : COPY.ownedSignIn;
    query('#deliveryCount').textContent = countText(state.deliveries.length, caps && caps.deliveries);
    query('#pieceCount').textContent = countText(state.pieces.length, caps && caps.pieces);
    query('#formerCount').textContent = countText(state.former.length, caps && caps.former);
    query('#deliveryList').replaceChildren(...state.deliveries.map(deliveryCard));
    query('#pieceList').replaceChildren(...state.pieces.map((piece) => {
      const card = pieceCard(piece, showPiece);
      card.classList.toggle('is-shown', piece.id === shownPiece);
      return card;
    }));
    query('#formerList').replaceChildren(...state.former.map((entry) => node('li', 'card owned-card', entry.record.name)));
    renderOffers();
  }

  // Fresh copy from the server; signed out shows empty sections
  async function load() {
    if (!api.user()) {
      state = empty();
    } else {
      const [owned, reward] = await Promise.all([api.owned(), api.reward()]);
      state = owned.ok ? { ...owned.data, reward: reward.ok ? reward.data.reward : null } : { ...state, reward: reward.ok ? reward.data.reward : state.reward };
    }
    render();
    hooks.changed();
  }

  // A press on any other card ends the reveal
  query('.archive-inventory').addEventListener('click', (event) => {
    if (event.target.closest('#pieceList, #deliveryList, #ownedOffers')) return;
    shownPiece = null;
    clearReveal();
    for (const card of query('#pieceList').children) card.classList.remove('is-shown');
  }, true);
  app.modeListeners.push((mode) => {
    if (mode === 'collection') load();
    else clearReveal();
  });
  api.onChange(() => load());
  render();
  return {
    load,
    state: () => state,
    count: () => state.residents.length + state.pieces.length + state.deliveries.length,
  };
}
