import { dailyNumber } from './puzzleplay.js';

export const TERM_GAP_MS = 420; // one term lands, then the next drops
export const TERM_LAND_MS = 280; // a term falls from the camera this long
export const RESULT_PAUSE_MS = 380; // held breath before the verdict
export const RESULT_MS = 600; // stamp slam or strike and VOID writing
export const ROW_GAP_MS = 240; // after a verdict, the next row starts
export const SLIP_SLIDE_MS = 720; // the Permit Delivery slip slides in and clips on
export const FORM_PAD = 6; // digits of the player id on the form number

// Terms of one resident line: base, happiness, perks, multiplier, final chance
export function residentTerms(row) {
  return [
    { kind: 'base', value: row.base },
    { kind: 'happy', value: row.bonus },
    ...perkTerms(row),
    { kind: 'times', value: row.multiplier },
    { kind: 'equals', value: row.chance },
  ];
}

// Perk luck: one term per perk; older rewards stored one total
const perkTerms = (row) => (row.perks && row.perks.length > 0 ? row.perks.map((part) => ({ kind: 'perk', id: part.id, value: part.share })) : row.luck > 0 ? [{ kind: 'perk', value: row.luck }] : []);

// Permit Delivery: base, any perk luck (older rewards folded it into the base), multiplier
export const deliveryTerms = (delivery) => [
  { kind: 'base', value: delivery.base },
  ...perkTerms(delivery),
  { kind: 'times', value: delivery.multiplier },
  { kind: 'equals', value: delivery.chance },
];

// Rows of the form in order; the rolled number never leaves here
export function applicationRows(reward) {
  const residents = reward.residents.map((row) => ({ kind: 'resident', id: row.id, name: row.name, looks: row.looks, rarity: row.rarity, terms: residentTerms(row), approved: !!row.offered }));
  return { residents, delivery: { kind: 'delivery', terms: deliveryTerms(reward.delivery), approved: !!reward.delivery.won, id: reward.delivery.id ?? null, opened: !!reward.delivery.opened } };
}

// When each term lands and each verdict shows, in ms from the start
export function applicationTimeline(rows) {
  let at = 0;
  const timeRow = (row) => {
    const terms = row.terms.map(() => {
      const start = at;
      at += TERM_GAP_MS;
      return start;
    });
    const result = at - TERM_GAP_MS + TERM_LAND_MS + RESULT_PAUSE_MS;
    const done = result + RESULT_MS;
    at = done + ROW_GAP_MS;
    return { terms, result, done };
  };
  const residents = rows.residents.map(timeRow);
  const slip = at;
  at += SLIP_SLIDE_MS;
  const delivery = timeRow(rows.delivery);
  return { residents, slip, delivery, end: delivery.done };
}

// One resident a day: Accept shows on approved rows until a pick or midnight
export function pickState(reward, now = Date.now()) {
  const expired = !reward.picked && now >= reward.expires;
  const open = !reward.picked && !expired;
  return { picked: reward.picked || null, expired, acceptable: open ? reward.choices.filter((id) => reward.residents.some((row) => row.id === id && row.offered)) : [] };
}

// The application waits while a resident can still be accepted or the slip is unopened
export function applicationWaiting(reward, now = Date.now()) {
  if (!reward) return false;
  return pickState(reward, now).acceptable.length > 0 || (!!reward.delivery.won && Number.isInteger(reward.delivery.id) && !reward.delivery.opened);
}

// Form number from the Daily and the player
export const formNumber = (date, playerId) => `TA-${dailyNumber(date)}-${String(playerId || 0).padStart(FORM_PAD, '0')}`;
