import { renderResidentCards, renderPerkCards } from './residentview.js';
import { renderResidentCard } from './residentcard.js';
import { cardPortraitOf } from './portrait.js';
import { confirmAt } from './confirm.js';
import { makeResidentFigure, figureKey } from '../core/figure.js';
import { collectionFilterBar, filterOwned, withPlaces } from './collectionfilter.js';
import { figureMesh } from '../render/figure.js';
import { COPY } from './copy.js';
import { temperamentLines } from './perktext.js';
import { emptyNote } from './ownedarchive.js';
import { SYNC_CAPS, DEFAULT_RESIDENT_SOURCE } from '../config.js';
import { residentOrigin } from '../core/roster.js';
import { residentKey, ownedIdOf } from '../core/arcology.js';
import { liveWants } from '../core/nextto.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// Saved residents that are visitors; Daily ones are owned on the server now
export const visitorsOf = (records) => records.filter((record) => residentOrigin(record).source !== DEFAULT_RESIDENT_SOURCE);

// Residents sections of the Collection page: owned residents and visitors, the turning figure and their traits
// account: user() and setAvatar(avatar), read only while a resident is shown; owned(): {residents, caps} from the server
export function setupResidentArchive(app, { store, showroom, archive, account, owned = () => ({ residents: [], caps: null }), housed = () => new Set(), perksAt = () => null }) {
  const query = (selector) => document.querySelector(selector);
  const page = query('#archive');
  const section = query('#archiveResidents');
  const list = query('#residentList');
  const ownedList = query('#ownedResidentList');
  const detail = query('#archiveResident');
  // Shown resident as group and looks, so an owned and a visitor copy never mix
  let shown = null;
  // Owned records get their row id, since puzzle ids like r1 repeat across days
  // Perks ride along so the cards show their symbols; deployed marks those in the Arcology
  // A next-to want whose resident has left reads as the generic neighbour want
  const liveKeys = () => new Set(owned().residents.map((entry) => residentKey(entry.id)));
  const ownedRecord = (entry) => ({ ...entry.record, wants: liveWants(entry.record.wants, liveKeys()), id: `owned-${entry.id}`, perks: entry.perks || entry.record.perks || null, deployed: entry.status === 'arcology' });
  // In the Arcology: filed there, or housed in its draft (a draft is not filed yet)
  const placedResidents = () => withPlaces(owned().residents, housed(() => render()));
  const ownedRecords = () => placedResidents().map(ownedRecord);
  const perkList = query('#ownedPerkList');
  const perkToggle = query('#ownedPerksToggle');
  let perkView = false;
  perkToggle.addEventListener('click', () => {
    perkView = !perkView;
    render();
  });
  const filters = collectionFilterBar(() => render());
  document.querySelector('#ownedResidentList').before(filters.bar);
  // Former residents left on a notice; their cards keep the stamp
  const formerRecords = () => (owned().former || []).map((entry) => ({ ...entry.record, id: `former-${entry.id}` }));
  const groupOf = (group) => (group === 'owned' ? ownedRecords() : group === 'former' ? formerRecords() : visitorsOf(store.list()));
  const ownedEntryOf = (group) => (group === 'owned' ? owned().residents : group === 'former' ? owned().former || [] : []);
  const shownEntry = () => (shown ? ownedEntryOf(shown.group).find((entry) => entry.record.looks === shown.looks) || null : null);
  const shownRecord = () => (shown ? groupOf(shown.group).find((entry) => entry.looks === shown.looks) || null : null);
  const shownPerk = () => (shown && shown.group !== 'visitor' ? (shownEntry() || {}).perk || null : null);
  const figures = new Map();
  const figureOf = (record) => {
    if (!figures.has(figureKey(record))) figures.set(figureKey(record), makeResidentFigure(record));
    return figures.get(figureKey(record));
  };
  const cardPortrait = (record) => cardPortraitOf(figureKey(record), figureOf(record));
  const nameOf = (id) => {
    // A want naming one of the player's own residents, by plan key
    const own = ownedIdOf(id);
    if (own !== null) return ([...owned().residents, ...(owned().former || [])].find((entry) => entry.id === own) || { record: { name: COPY.residentTitle } }).record.name;
    const record = (shown ? groupOf(shown.group) : store.list()).find((entry) => entry.id === id);
    return record ? record.name : COPY.residentTitle;
  };

  function showFigure() {
    const record = shownRecord();
    if (!record || app.mode !== 'collection') return;
    const figure = figureOf(record);
    showroom.showFigure(figureMesh(figure), figure.heightMm);
  }

  function render() {
    const records = visitorsOf(store.list());
    // Owned residents through the filter bar; the count stays the full Collection
    filters.bar.hidden = owned().residents.length === 0;
    filters.setPerks(owned().residents);
    const mine = filterOwned(placedResidents(), filters.choice()).map(ownedRecord);
    // Perks view: each perk of the filtered residents, with its value and owner
    perkToggle.hidden = owned().residents.length === 0;
    perkToggle.setAttribute('aria-pressed', String(perkView));
    perkToggle.textContent = perkView ? COPY.perksViewBack : COPY.perksView;
    ownedList.hidden = perkView;
    perkList.hidden = !perkView;
    if (perkView) renderPerkCards(perkList, mine.flatMap((record) => ((record.perks && record.perks.perks) || []).map((perk) => ({ perk, record }))), { onPress: (record) => choose(record, 'owned') });
    const caps = owned().caps;
    section.hidden = false;
    query('#archiveResidentCount').textContent = fill(COPY.sectionCount, { count: records.length, cap: SYNC_CAPS.residents });
    query('#ownedResidentCount').textContent = caps ? fill(COPY.sectionCount, { count: mine.length, cap: caps.residents }) : '';
    const record = shownRecord();
    page.dataset.shown = record ? 'resident' : 'module';
    detail.hidden = !record;
    if (record) {
      renderResidentCard(detail, record, {
        nameOf,
        perk: shownPerk(),
        perks: shown && shown.group !== 'visitor' ? (shownEntry() || {}).perks || null : null,
        temperament: shown && shown.group !== 'visitor' ? temperamentLines((shownEntry() || {}).temperament, (shownEntry() || {}).revealed) : null,
        notice: !!(shownEntry() || {}).notice || (!!shown && shown.group === 'former'),
        equipped: (entry) => account.user()?.avatar?.looks === entry.looks,
        // An owned resident sends its row id, so the server can frame the avatar in its rarity
        equip: (entry) => account.setAvatar({ looks: entry.looks, name: entry.name, ...(shown && shown.group === 'owned' && shownEntry() ? { owned: shownEntry().id } : {}) }),
      });
    }
    const pressed = (group) => (record && shown.group === group ? record.id : null);
    // A resident housed in the Arcology shows its perks as the Arcology judges them
    renderResidentCards(ownedList, mine, { evaluationOf: () => null, portrait: cardPortrait, nameOf, onPress: (entry) => choose(entry, 'owned'), pressedId: pressed('owned'), shownId: pressed('owned'), extraOf: (entry) => perksAt(entry.id), meterShown: false, rentShown: false });
    renderResidentCards(list, records, { evaluationOf: () => null, portrait: cardPortrait, nameOf, onPress: (entry) => choose(entry, 'visitor'), pressedId: pressed('visitor'), shownId: pressed('visitor'), meterShown: false, rentShown: false });
    renderResidentCards(query('#formerList'), formerRecords(), { evaluationOf: () => null, portrait: cardPortrait, nameOf, onPress: (entry) => choose(entry, 'former'), pressedId: pressed('former'), shownId: pressed('former'), meterShown: false, rentShown: false });
    emptyNote(ownedList, placedResidents().length === 0 ? COPY.emptyResidents : COPY.emptyResidentsFiltered, !!owned().caps && !perkView && mine.length === 0);
    emptyNote(query('#formerList'), COPY.emptyFormer, !!owned().caps && formerRecords().length === 0);
    // Each card gets a remove button, like module cards
    [...list.children].forEach((card, index) => {
      const entry = records[index];
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'card-remove';
      remove.textContent = '×';
      remove.title = COPY.residentRemove;
      remove.setAttribute('aria-label', `${COPY.residentRemove} ${entry.name}`);
      remove.addEventListener('click', async (event) => {
        event.stopPropagation();
        if (!(await confirmAt(remove, COPY.confirmDeleteResident))) return;
        store.remove(entry.looks);
        if (shown && shown.group === 'visitor' && shown.looks === entry.looks) leave();
        refresh();
      });
      remove.addEventListener('keydown', (event) => event.stopPropagation());
      card.append(remove);
    });
  }

  function refresh() {
    render();
    archive.render();
  }

  function choose(record, group) {
    shown = { group, looks: record.looks };
    render();
    showFigure();
  }

  // Back to modules: the module showroom and inspector return
  function leave() {
    if (shown === null) return;
    shown = null;
    render();
    archive.reshow();
  }

  app.modeListeners.push((mode) => {
    if (mode === 'collection') showFigure();
  });
  render();
  return { refresh, render, leave, count: () => visitorsOf(store.list()).length + ownedRecords().length };
}
