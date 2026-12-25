import { COPY } from './copy.js';
import { FAMILIES } from '../core/catalog.js';
import { pieceVariant, pieceRarity, quirkOf } from '../core/owned.js';
import { applicationWaiting } from '../core/application.js';
import { openReveal, darkenScreen, REVEAL_DARK_MS } from './revealview.js';
import { revealVariant } from '../core/reveal.js';
import { dailyNumber } from '../core/puzzleplay.js';
import { later, motion } from './motionclock.js';
import { createRevealProps } from '../render/revealprops.js';
import { makeThumb } from './collection.js';
import { moduleCardBody } from './cards.js';
import { functionBricks } from '../core/modfunctions.js';
import { ownedBrickCost } from '../core/arcology.js';
import { bricksText } from './arcologyhelp.js';
import { pieceFunction, pieceExtras, pieceRolls } from '../core/piecefacts.js';
import { cardFacts, amenityInfo, pieceLines } from './functiontext.js';
import { variantKey } from '../core/grid.js';

const DATE_STYLE = { month: 'short', day: 'numeric', year: 'numeric' }; // Delivery arrival date
const THUMB_BATCH = 12; // owned piece pictures built per worker call

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
// A helpful line under an empty Collection section, kept right after its list
export function emptyNote(list, text, empty) {
  if (!list) return;
  let note = list.nextElementSibling;
  if (!note || !note.classList.contains('section-empty')) {
    note = node('p', 'hint section-empty');
    list.after(note);
  }
  note.textContent = text;
  note.hidden = !empty;
}
const countText = (count, cap) => (cap ? fill(COPY.sectionCount, { count, cap }) : '');
export const pieceName = (piece) => (FAMILIES[piece.family] ? FAMILIES[piece.family].label : piece.family);

// Owned piece card: the fixed module card
export function pieceCard(piece, onPress, thumb = '') {
  const card = node('li', 'card piece-card');
  const rarity = pieceRarity(piece);
  const variant = pieceVariant(piece);
  card.dataset.rarity = rarity;
  card.dataset.id = String(piece.id);
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  // Same fixed card as the Build tray: tag, picture, name, one info row, cost to place
  const facts = cardFacts(pieceFunction(piece), piece.family, rarity, pieceExtras(piece).special, piece.fp, pieceRolls(piece));
  const cost = variant ? functionBricks(pieceFunction(piece), ownedBrickCost(variant, rarity)) : null;
  moduleCardBody(card, { rarity, thumb, name: pieceName(piece), facts, cost });
  // A quirk would push the tag about, so it lives in the tooltip
  const quirk = quirkOf(piece);
  card.title = [quirk ? `${pieceName(piece)}, ${COPY.quirkNames[quirk] || quirk}` : pieceName(piece), facts.tip].filter(Boolean).join('\n');
  card.addEventListener('click', () => onPress(piece));
  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onPress(piece);
  });
  return card;
}

// Info panel lines of an owned piece: an amenity's sections, else its function or boost and needs
export function pieceInfo(piece) {
  const rarity = pieceRarity(piece);
  const fn = pieceFunction(piece);
  const amenity = amenityInfo(fn, piece.family, rarity, piece.fp, null, pieceRolls(piece));
  return amenity ? [{ amenity }] : pieceLines(fn, piece.family, rarity, pieceExtras(piece).special, piece.fp);
}

// Owned residents' data, Deliveries, owned pieces, former residents and open offers, all from the server
// hooks: leaveResident() before a piece shows, changed() after new data, openApplication(reward), reducedMotion(), goArcology()
export function setupOwnedArchive(app, { api, archive, showroom, moduleView = null, hooks }) {
  const query = (selector) => document.querySelector(selector);
  const stage = query('#showroomStage');
  const note = query('#ownedNote');
  const empty = () => ({ residents: [], former: [], pieces: [], deliveries: [], caps: null, reward: null });
  let state = empty();
  let shownPiece = null;
  let revealing = null;
  const thumbs = new Map();
  let building = false;

  // Pictures by variant key, built a batch at a time while the Collection is open
  const thumbOf = (piece) => thumbs.get(variantKey(pieceVariant(piece))) || '';
  async function fillThumbs() {
    if (building || !moduleView || app.mode !== 'collection') return;
    const missing = [...new Map(state.pieces.map(pieceVariant).filter(Boolean).map((variant) => [variantKey(variant), variant])).entries()].filter(([key]) => !thumbs.has(key));
    if (missing.length === 0) return;
    building = true;
    const batch = missing.slice(0, THUMB_BATCH);
    try {
      await moduleView.prepare(batch.map(([, variant]) => variant));
    } catch {
      // a failed build leaves the card without a picture
    }
    for (const [key] of batch) {
      const part = moduleView.partOf(key);
      thumbs.set(key, part ? makeThumb(part) : '');
    }
    for (const card of query('#pieceList').children) {
      const piece = state.pieces.find((item) => String(item.id) === card.dataset.id);
      const picture = piece ? thumbOf(piece) : '';
      if (picture && !card.querySelector('img').src) card.querySelector('img').src = picture;
    }
    building = false;
    fillThumbs();
  }

  function clearReveal() {
    if (revealing) revealing.close();
    revealing = null;
  }

  function showPiece(piece) {
    clearReveal();
    hooks.leaveResident();
    shownPiece = piece.id;
    render();
    return archive.showPiece(pieceVariant(piece), pieceInfo(piece));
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
    if (hooks.received) hooks.received();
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
    emptyNote(query('#deliveryList'), COPY.emptyDeliveries, !!api.user() && state.deliveries.length === 0);
    query('#pieceList').replaceChildren(...state.pieces.map((piece) => {
      const card = pieceCard(piece, showPiece, thumbOf(piece));
      card.classList.toggle('is-shown', piece.id === shownPiece);
      return card;
    }));
    emptyNote(query('#pieceList'), COPY.emptyPieces, !!api.user() && state.pieces.length === 0);
    renderOffers();
    fillThumbs();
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
