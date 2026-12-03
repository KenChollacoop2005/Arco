import { COPY } from './copy.js';
import { rarityTag } from './residentcard.js';
import { DELIVERY_CHOICE } from '../core/rewards.js';

const REVEAL_STEP_MS = 450; // gap between roll reveals, the draft reveal

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
export const percentText = (share) => `${Math.round(share * 1000) / 10}%`;
export const timesText = (value) => `x${value.toFixed(2)}`;

// The maths line for one resident: base, happiness bonus, multiplier, final chance
export const offerMaths = (row) => fill(row.luck ? COPY.rewardMathsLuck : COPY.rewardMaths, { base: percentText(row.base), bonus: percentText(row.bonus), luck: percentText(row.luck || 0), multiplier: timesText(row.multiplier), chance: percentText(row.chance) });
export const deliveryMaths = (delivery) => fill(COPY.rewardDeliveryMaths, { base: percentText(delivery.base), multiplier: timesText(delivery.multiplier), chance: percentText(delivery.chance) });

// One row: name, maths, then the roll and its result, revealed in turn
function rollRow(label, maths, roll, won, wonText, lostText, index, rarity = null, extra = '') {
  const item = node('li', `reward-row ${won ? 'is-won' : 'is-lost'}`);
  item.style.setProperty('--reveal-delay', `${index * REVEAL_STEP_MS}ms`);
  const head = node('div', 'reward-head');
  head.append(node('strong', 'reward-name', label));
  if (rarity) head.append(rarityTag(rarity));
  const result = node('p', 'reward-result');
  result.append(node('span', 'reward-roll', fill(COPY.rewardRoll, { roll: percentText(roll) })), node('span', 'reward-verdict', won ? wonText : lostText));
  item.append(head, node('p', 'reward-maths', maths), ...(extra ? [node('p', 'reward-perks', extra)] : []), result);
  return item;
}

// Reward section: every roll, then one pick among the wins
// onPick(choice) resolves to {ok, error}; nameOf(choice) gives the choice's label
export function renderReward(section, reward, { onPick, nameOf }) {
  section.replaceChildren();
  section.hidden = !reward;
  if (!reward) return;
  section.append(node('h3', 'reward-title', COPY.rewardTitle));
  const rows = node('ol', 'reward-rows');
  // Arcology luck shows as its own line under each resident's maths
  reward.residents.forEach((row, index) => rows.append(rollRow(row.name, offerMaths(row), row.roll, row.offered, COPY.rewardOffer, COPY.rewardNoOffer, index, row.rarity, row.luck ? fill(COPY.rewardPerkLine, { luck: percentText(row.luck) }) : '')));
  const delivery = reward.delivery;
  rows.append(rollRow(COPY.deliveryName, deliveryMaths(delivery), delivery.roll, delivery.won, COPY.rewardWon, COPY.rewardMissed, reward.residents.length));
  section.append(rows);
  const picks = node('div', 'reward-picks');
  picks.style.setProperty('--reveal-delay', `${(reward.residents.length + 1) * REVEAL_STEP_MS}ms`);
  const status = node('p', 'status reward-status');
  status.setAttribute('role', 'status');
  const label = (choice) => (choice === DELIVERY_CHOICE ? COPY.deliveryName : nameOf(choice));
  if (reward.choices.length === 0) status.textContent = COPY.rewardNone;
  else if (reward.picked) status.textContent = fill(COPY.rewardPicked, { name: label(reward.picked) });
  else if (reward.expired) status.textContent = COPY.rewardExpired;
  else {
    picks.append(node('p', 'hint reward-hint', COPY.rewardPickHint));
    const buttons = reward.choices.map((choice) => {
      const button = node('button', 'primary reward-take', choice === DELIVERY_CHOICE ? COPY.rewardTakeDelivery : fill(COPY.rewardTake, { name: label(choice) }));
      button.type = 'button';
      button.dataset.choice = choice;
      button.addEventListener('click', async () => {
        for (const other of buttons) other.disabled = true;
        status.textContent = COPY.rewardWorking;
        const result = await onPick(choice);
        if (result.ok) {
          status.textContent = choice === DELIVERY_CHOICE ? COPY.rewardTakenDelivery : fill(COPY.rewardTaken, { name: label(choice) });
          for (const other of buttons) other.hidden = other !== button;
          return;
        }
        status.textContent = COPY.rewardErrors[result.error] || COPY.rewardErrors.server;
        if (!['already-picked', 'reward-expired'].includes(result.error)) for (const other of buttons) other.disabled = false;
      });
      return button;
    });
    const row = node('div', 'button-grid reward-buttons');
    row.append(...buttons);
    picks.append(row);
  }
  picks.append(status);
  section.append(picks);
}
