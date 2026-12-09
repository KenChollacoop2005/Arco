import { COPY } from './copy.js';
import { RARITY_CHIPS, TRAIT_CHECKS, emptyChoice, filterResidents, filtering } from '../core/residentfilter.js';

// Residents tray search, rarity chips and tick boxes (Arcology); onChange() redraws the tray
export function setupResidentFilters(root, { onChange }) {
  const choice = emptyChoice();
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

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

  const chips = node('fieldset', 'seg resident-rarity');
  chips.setAttribute('aria-label', COPY.residentRarityLabel);
  for (const id of RARITY_CHIPS) {
    const label = node('label');
    const input = node('input');
    input.type = 'radio';
    input.name = 'residentRarity';
    input.value = id;
    input.checked = id === choice.rarity;
    input.addEventListener('change', () => {
      choice.rarity = id;
      onChange();
    });
    label.append(input, node('span', '', id === 'all' ? COPY.residentRarityAll : COPY.rarityNames[id]));
    chips.append(label);
  }

  const checks = node('div', 'resident-checks');
  for (const id of TRAIT_CHECKS) {
    const label = node('label', 'check');
    const input = node('input');
    input.type = 'checkbox';
    input.value = id;
    input.addEventListener('change', () => {
      choice.checks = TRAIT_CHECKS.filter((check) => checks.querySelector(`input[value="${check}"]`).checked);
      onChange();
    });
    label.append(input, node('span', '', COPY.residentChecks[id]));
    checks.append(label);
  }
  root.replaceChildren(search, chips, checks);

  return {
    apply: (records, traitsOf) => filterResidents(records, choice, traitsOf),
    filtering: () => filtering(choice),
    // Housed residents shown by "In the Arcology" carry the home mark
    marksHoused: () => choice.checks.includes('in'),
  };
}
