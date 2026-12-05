import { COPY } from './copy.js';
import { FAMILIES } from '../core/catalog.js';
import { pieceVariant, pieceRarity, quirkOf } from '../core/owned.js';
import { applicationWaiting } from '../core/application.js';
import { openReveal, darkenScreen, REVEAL_DARK_MS } from './revealview.js';
import { revealVariant } from '../core/reveal.js';
import { dailyNumber } from '../core/puzzleplay.js';
import { rarityTag } from './residentcard.js';
import { later, motion } from './motionclock.js';
import { createRevealProps } from '../render/revealprops.js';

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
  card.append(rarityTag(pieceRarity(piece)), node('strong', 'card-name', pieceName(piece)), node('span', 'card-meta', fill(COPY.pieceFootprint, { fp: piece.fp })));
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
// hooks: leaveResident() before a piece shows, changed() after new data, openApplication(reward), reducedMotion(), goArcology()
export function setupOwnedArchive(app, { api, archive, showroom, hooks }) {
  const query = (selector) => document.querySelector(selector);
  const stage = query('#showroomStage');
  const note = query('#ownedNote');
  const empty = () => ({ residents: [], former: [], pieces: [], deliveries: [], caps: null, reward: null });
  let state = empty();
  let shownPiece = null;
  let revealing = null;

  function clearReveal() {
    if (revealing) revealing.close();
    revealing = null;
  }

  function showPiece(piece) {
    clearReveal();
    hooks.leaveResident();
    shownPiece = piece.id;
    render();
    return archive.showPiece(pieceVariant(piece));
  }

  // The reveal over the app; See in Collection leaves the piece on the plinth, Close goes back, or on to the Arcology
  function reveal(piece) {
    clearReveal();
    hooks.leaveResident();
    shownPiece = piece.id;
    render();
    const name = pieceName(piece);
    const ready = archive.showPiece(revealVariant(piece));
    const back = () => {
      revealing = null;
      shownPiece = null;
      render();
      archive.reshow();
    };
    revealing = openReveal({
      stage, showroom, piece, name, seed: piece.seed, ready, reducedMotion: hooks.reducedMotion(),
      props: createRevealProps(showroom, { rate: () => motion.rate }),
      onCollection() {
        revealing = null;
        query('#archiveStatus').textContent = fill(COPY.revealKept, { name });
      },
      onClose: back,
      onArcology() {
        back();
        hooks.goArcology();
      },
    });
  }

  // Opens one Permit Delivery on the server, then plays its reveal
  async function openDelivery(id, status = null) {
    if (status) status.textContent = COPY.deliveryOpening;
    // The screen goes black while the server answers
    const dark = !document.querySelector('.reveal-cover');
    const lift = darkenScreen();
    const [result] = await Promise.all([api.openDelivery(id), new Promise((done) => setTimeout(done, dark && !hooks.reducedMotion() ? REVEAL_DARK_MS : 0))]);
    if (!result.ok) {
      lift();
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
