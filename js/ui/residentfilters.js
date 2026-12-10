import { COPY } from './copy.js';
import { emptyChoice, filterResidents, filtering } from '../core/residentfilter.js';
import { RESIDENT_RARITIES } from '../config.js';

const RESIDENT_TABS = { housed: ['in'], unhoused: ['out'], perks: ['perk'] }; // tray tab to the filter boxes it ticks
const EVENT_RARITY = 'event'; // listed for later; no resident has it yet

// Residents tray, laid out like the Build tray: tabs, then name search and a rarity menu; onChange() redraws
export function setupResidentFilters(root, { onChange }) {
  const choice = emptyChoice();
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  // Tabs like Basic / Owned / Decor; pressing the open tab again shows everyone
  const tabs = node('fieldset', 'seg resident-tabs');
  tabs.setAttribute('aria-label', COPY.residentTabsLabel);
  let tab = null;
  for (const id of Object.keys(RESIDENT_TABS)) {
    const label = node('label');
    const input = node('input');
    input.type = 'radio';
    input.name = 'residentTab';
    input.value = id;
    input.addEventListener('click', () => {
      tab = tab === id ? null : id;
      input.checked = tab === id;
      choice.checks = tab ? RESIDENT_TABS[tab] : [];
      onChange();
    });
    label.append(input, node('span', '', COPY.residentTabs[id]));
    tabs.append(label);
  }

  const row = node('div', 'field-row');
  const search = node('input', 'search');
  search.type = 'search';
  search.placeholder = COPY.residentSearch;
  search.setAttribute('aria-label', COPY.residentSearch);
  search.autocomplete = 'off';
  search.spellcheck = false;
  search.addEventListener('input', () => {
    choice.search = search.value;
    onChange();
  });
  const rarity = node('select', 'select');
  rarity.setAttribute('aria-label', COPY.residentRarityLabel);
  for (const id of ['all', ...RESIDENT_RARITIES, EVENT_RARITY]) {
    const option = node('option', '', id === 'all' ? COPY.residentRarityAll : COPY.rarityNames[id]);
    option.value = id;
    rarity.append(option);
  }
  rarity.addEventListener('change', () => {
    choice.rarity = rarity.value;
    onChange();
  });
  row.append(search, rarity);
  root.replaceChildren(tabs, row);

  return {
    apply: (records, traitsOf) => filterResidents(records, choice, traitsOf),
    filtering: () => filtering(choice),
  };
}
