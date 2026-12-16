import { COPY } from './copy.js';
import { RESIDENT_RARITIES } from '../config.js';
import { perkName } from './perktext.js';

const ANY = ''; // a filter left open
const HAS_PERK = ':has'; // perk filter: any perk at all
const NO_PERK = ':none'; // perk filter: no perk
const PLACES = ['arcology', 'collection']; // deployed in the Arcology, or waiting in the Collection
const SORTS = ['newest', 'oldest', 'rarity', 'perk', 'place']; // sort choices, first is the default

const perkIdsOf = (entry) => ((entry.perks && entry.perks.perks) || []).map((perk) => perk.id);
const rarityRank = (entry) => RESIDENT_RARITIES.indexOf(entry.rarity);

// Owned residents with their place: one housed in the Arcology's draft counts as there before it is filed
// housed: resident keys (o + id) with a home in the draft
export const withPlaces = (entries, housed) => entries.map((entry) => (entry.status !== 'arcology' && housed.has(`o${entry.id}`) ? { ...entry, status: 'arcology' } : entry));

// Owned residents that pass the filters, in the chosen order
// choice: {rarity, perk, place, search, sort}; search matches perk names, any case
export function filterOwned(entries, choice) {
  const search = (choice.search || '').trim().toLowerCase();
  const kept = entries.filter((entry) => (!choice.rarity || entry.rarity === choice.rarity)
    && (!choice.perk || (choice.perk === HAS_PERK ? perkIdsOf(entry).length > 0 : choice.perk === NO_PERK ? perkIdsOf(entry).length === 0 : perkIdsOf(entry).includes(choice.perk)))
    && (!choice.place || entry.status === choice.place)
    && (!search || perkIdsOf(entry).some((id) => perkName(id).toLowerCase().includes(search))));
  const firstPerk = (entry) => perkIdsOf(entry).map(perkName).sort()[0] || '￿';
  const by = {
    newest: (first, second) => second.acquired - first.acquired || second.id - first.id,
    oldest: (first, second) => first.acquired - second.acquired || first.id - second.id,
    rarity: (first, second) => rarityRank(second) - rarityRank(first) || second.acquired - first.acquired,
    perk: (first, second) => firstPerk(first).localeCompare(firstPerk(second)) || second.acquired - first.acquired,
    place: (first, second) => PLACES.indexOf(first.status) - PLACES.indexOf(second.status) || second.acquired - first.acquired,
  };
  return [...kept].sort(by[SORTS.includes(choice.sort) ? choice.sort : SORTS[0]]);
}

function select(label, options, onChange) {
  const wrap = document.createElement('label');
  wrap.className = 'collection-filter';
  const name = document.createElement('span');
  name.textContent = label;
  const field = document.createElement('select');
  for (const [value, text] of options) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    field.append(option);
  }
  field.addEventListener('change', () => onChange(field.value));
  wrap.append(name, field);
  return { wrap, field };
}

// Filter bar over the owned residents; onChange(choice) after every change
export function collectionFilterBar(onChange) {
  const choice = { rarity: ANY, perk: ANY, place: ANY, search: '', sort: SORTS[0] };
  const bar = document.createElement('div');
  bar.className = 'collection-filters';
  const changed = (field) => (value) => {
    choice[field] = value;
    onChange({ ...choice });
  };
  const rarity = select(COPY.filterRarity, [[ANY, COPY.filterAny], ...RESIDENT_RARITIES.map((id) => [id, COPY.rarityNames[id] || id])], changed('rarity'));
  // The perk list always opens with All, Has a perk and No perk
  const perkFixed = () => [[ANY, COPY.filterAll], [HAS_PERK, COPY.filterHasPerk], [NO_PERK, COPY.filterNoPerk]];
  const perk = select(COPY.filterPerk, perkFixed(), changed('perk'));
  const place = select(COPY.filterPlace, [[ANY, COPY.filterAny], ...PLACES.map((id) => [id, COPY.filterPlaces[id]])], changed('place'));
  const sort = select(COPY.filterSort, SORTS.map((id) => [id, COPY.filterSorts[id]]), changed('sort'));
  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'collection-search';
  search.placeholder = COPY.filterSearch;
  search.setAttribute('aria-label', COPY.filterSearch);
  search.addEventListener('input', () => changed('search')(search.value));
  bar.append(rarity.wrap, perk.wrap, place.wrap, sort.wrap, search);
  return {
    bar,
    choice: () => ({ ...choice }),
    // Perk choices follow the perks the owned residents have
    setPerks(entries) {
      const ids = [...new Set(entries.flatMap(perkIdsOf))].sort((first, second) => perkName(first).localeCompare(perkName(second)));
      const keep = ids.includes(choice.perk) || choice.perk === HAS_PERK || choice.perk === NO_PERK ? choice.perk : ANY;
      perk.field.replaceChildren();
      for (const [value, text] of [...perkFixed(), ...ids.map((id) => [id, perkName(id)])]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = text;
        perk.field.append(option);
      }
      perk.field.value = keep;
      choice.perk = keep;
    },
  };
}
