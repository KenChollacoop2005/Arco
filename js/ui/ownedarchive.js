import { COPY } from './copy.js';
import { FAMILIES } from '../core/catalog.js';
import { pieceVariant, pieceRarity, quirkOf } from '../core/owned.js';
import { applicationWaiting } from '../core/application.js';
import { revealBeats } from '../core/reveal.js';
import { dailyNumber } from '../core/puzzleplay.js';
import { rarityTag } from './residentcard.js';
import { later } from './motionclock.js';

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
// hooks: leaveResident() before a piece shows, changed() after new data, openApplication(reward), reducedMotion()
export function setupOwnedArchive(app, { api, archive, hooks }) {
  const query = (selector) => document.querySelector(selector);
  const stage = query('#showroomStage');
  const stamp = query('#revealStamp');
  const tier = query('#revealTier');
  const envelope = query('#revealEnvelope');
  const note = query('#ownedNote');
  const empty = () => ({ residents: [], former: [], pieces: [], deliveries: [], caps: null, reward: null });
  let state = empty();
  let shownPiece = null;
  let timers = [];

  function clearReveal() {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    delete stage.dataset.reveal;
    delete stage.dataset.tier;
    delete stage.dataset.beat;
    stamp.hidden = true;
    tier.hidden = true;
    envelope.hidden = true;
  }

  function showPiece(piece) {
    clearReveal();
    hooks.leaveResident();
    shownPiece = piece.id;
    render();
    return archive.showPiece(pieceVariant(piece));
  }

  // The stamp and turning model, as the reveal ends
  function landStamp(rarity) {
    stamp.textContent = COPY.rarityNames[rarity] || rarity;
    stamp.dataset.rarity = rarity;
    stamp.hidden = false;
  }

  // Envelope opens, pencil sketch, linework, rarity climbs to the real one, stamp
  async function reveal(piece) {
    clearReveal();
    hooks.leaveResident();
    shownPiece = piece.id;
    const rarity = pieceRarity(piece);
    if (hooks.reducedMotion()) {
      await archive.showPiece(pieceVariant(piece));
      landStamp(rarity);
      return;
    }
    stage.dataset.reveal = 'envelope';
    envelope.hidden = false;
    await archive.showPiece(pieceVariant(piece));
    revealBeats(rarity, piece.seed).forEach((beat, index) => timers.push(later(() => {
      if (beat.phase === 'stamp') {
        landStamp(rarity);
        return;
      }
      stage.dataset.reveal = beat.phase;
      if (beat.phase === 'sketch') envelope.hidden = true;
      if (beat.phase !== 'tier') return;
      // Each upgrade is its own moment: label, glow and a small shake
      stage.dataset.tier = beat.tier;
      stage.dataset.beat = String(index % 2);
      tier.dataset.rarity = beat.tier;
      tier.dataset.beat = String(index % 2);
      tier.textContent = COPY.rarityNames[beat.tier] || beat.tier;
      tier.hidden = false;
    }, beat.at)));
  }

  // Opens one Permit Delivery on the server, then plays its reveal
  async function openDelivery(id, status = null) {
    if (status) status.textContent = COPY.deliveryOpening;
    const result = await api.openDelivery(id);
    if (!result.ok) {
      if (status) status.textContent = COPY.rewardErrors[result.error] || COPY.rewardErrors.server;
      return result;
    }
    await load();
    reveal(result.data.piece);
    return result;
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
      if (!(await openDelivery(delivery.id, status)).ok) open.disabled = false;
    });
    card.append(node('strong', 'card-name', COPY.deliveryCard), node('span', 'card-meta', fill(COPY.deliveryArrived, { date: new Date(delivery.granted).toLocaleDateString('en-US', DATE_STYLE) })), open, status);
    return card;
  }

  // The Tenancy Application waits here until midnight Eastern
  function renderOffers() {
    const section = query('#ownedOffers');
    const reward = state.reward;
    const waiting = applicationWaiting(reward) && reward.choices.length > 0 && !reward.picked && !reward.expired;
    section.replaceChildren();
    section.hidden = !waiting;
    if (!waiting) return;
    const card = node('div', 'application-card');
    const open = node('button', 'primary', COPY.applicationOpen);
    open.type = 'button';
    open.addEventListener('click', () => hooks.openApplication(reward));
    card.append(node('strong', 'card-name', COPY.applicationCard), node('span', 'card-meta', fill(COPY.applicationCardNote, { number: dailyNumber(reward.date) })), open);
    section.append(card);
  }

  function render() {
    const caps = state.caps;
    note.hidden = !!api.user();
    note.textContent = api.user() ? '' : COPY.ownedSignIn;
    query('#deliveryCount').textContent = countText(state.deliveries.length, caps && caps.deliveries);
    query('#pieceCount').textContent = countText(state.pieces.length, caps && caps.pieces);
    query('#formerCount').textContent = countText(state.former.length, caps && caps.former);
    query('#deliveryList').replaceChildren(...state.deliveries.map(deliveryCard));
    query('#deliveryNext').hidden = state.deliveries.length < 2;
    query('#pieceList').replaceChildren(...state.pieces.map((piece) => {
      const card = pieceCard(piece, showPiece);
      card.classList.toggle('is-shown', piece.id === shownPiece);
      return card;
    }));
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
  // Open next: the oldest waiting Permit Delivery
  query('#deliveryNext').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const next = state.deliveries[0];
    if (!next || button.disabled) return;
    button.disabled = true;
    await openDelivery(next.id);
    button.disabled = false;
  });
  app.modeListeners.push((mode) => {
    if (mode === 'collection') load();
    else clearReveal();
  });
  api.onChange(() => load());
  render();
  return {
    load,
    openDelivery: (id) => openDelivery(id),
    reveal: (piece) => reveal(piece),
    state: () => state,
    count: () => state.residents.length + state.pieces.length + state.deliveries.length,
  };
}
