import { OWNED_SOURCE_DAILY, TEMPERAMENTS, DEFAULT_RESIDENT_RARITY } from './config.js';
import { rollPerks, perksOfRow } from '../../js/core/perks.js';
import { freshRng } from '../../js/core/rng.js';
import { residentRecord } from '../../js/core/roster.js';
import { rollLike, likeOf } from '../../js/core/likes.js';
import { layoutHomeFamily, puzzleHomeOf } from '../../js/core/puzzlehome.js';
import { aimNextTo } from '../../js/core/nextto.js';

export const OWNED_RESIDENTS_SQL = 'SELECT * FROM owned_residents WHERE user_id = ?1 ORDER BY acquired, id';
export const NEIGHBOUR_POOL_SQL = 'SELECT id, status FROM owned_residents WHERE user_id = ?1 ORDER BY id'; // residents a next-to want may name
export const OWNED_PIECES_SQL = 'SELECT * FROM owned_pieces WHERE user_id = ?1 ORDER BY acquired, id';
export const OPEN_DELIVERIES_SQL = 'SELECT id, granted FROM deliveries WHERE user_id = ?1 AND opened IS NULL ORDER BY granted, id';
// Live counts against the caps: residents not yet former, unopened Deliveries, pieces
export const OWNED_COUNTS_SQL = `SELECT
  (SELECT COUNT(*) FROM owned_residents WHERE user_id = ?1 AND status <> 'former') AS residents,
  (SELECT COUNT(*) FROM deliveries WHERE user_id = ?1 AND opened IS NULL) AS deliveries,
  (SELECT COUNT(*) FROM owned_pieces WHERE user_id = ?1) AS pieces`;
export const INSERT_RESIDENT_SQL = `INSERT INTO owned_residents (user_id, data, seed, rarity, source, perk, temperament, status, acquired, origin, perks, home_family, likes)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'collection', ?8, ?9, ?10, ?11, ?12) RETURNING *`;
// A won Permit Delivery joins the Collection once per Daily, while there is room
export const GRANT_DELIVERY_SQL = `INSERT OR IGNORE INTO deliveries (user_id, contents, granted, origin)
  SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM deliveries WHERE user_id = ?1 AND opened IS NULL) < ?5`;
export const DELIVERY_OF_SQL = 'SELECT id, opened FROM deliveries WHERE user_id = ?1 AND origin = ?2';
export const INSERT_DELIVERY_SQL = 'INSERT INTO deliveries (user_id, contents, granted, origin) VALUES (?1, ?2, ?3, ?4) RETURNING id, granted';
export const INSERT_PIECE_SQL = `INSERT INTO owned_pieces (user_id, family, fp, rarity, seed, quirk, acquired, delivery_id)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) RETURNING *`;

export const rewardOrigin = (date) => `daily:${date}`;

// Owned resident as the browser sees it: a Common's rule stays hidden; a rarer one's temperament word shows, its rule once revealed
export function ownedResidentView(row) {
  const word = row.rarity !== DEFAULT_RESIDENT_RARITY && TEMPERAMENTS.includes(row.temperament);
  return {
    id: row.id, record: { ...JSON.parse(row.data), rarity: row.rarity, source: row.source, collected: row.acquired, homeFamily: puzzleHomeOf(row.home_family, row.seed) }, rarity: row.rarity, source: row.source,
    perk: row.perk ? JSON.parse(row.perk) : null, perks: perksOfRow(row), status: row.status, acquired: row.acquired, left: row.left_at ?? null, legacy: !!row.legacy,
    notice: row.notice_at ?? null, leaves: row.leaves_at ?? null, grace: !!row.grace_used, warned: !!row.warned, likes: likeOf(row.likes),
    ...(word ? { temperament: row.temperament, revealed: !!row.revealed } : {}),
  };
}

export const pieceView = (row) => ({ id: row.id, family: row.family, fp: row.fp, rarity: row.rarity, seed: row.seed, quirk: row.quirk ?? null, skin: row.skin_id ?? null, acquired: row.acquired });

// Unopened Delivery: only its id and date
export const deliveryView = (row) => ({ id: row.id, granted: row.granted });

// Records of the residents a reward offers, kept with it for the pick, with the kind of home each lived in
export function offerRecords(puzzle, rolls, layout = null) {
  const offered = new Set(rolls.residents.filter((row) => row.offered).map((row) => row.id));
  return Object.fromEntries(puzzle.residents.filter((resident) => offered.has(resident.id)).map((resident) => [resident.id, { ...residentRecord(resident, null), homeFamily: layoutHomeFamily(puzzle, layout, resident.id) }]));
}

// Bind values for INSERT_RESIDENT_SQL from a picked offer; lived: the puzzle home looked up for offers older than it
// pool: the player's residents a next-to want may name (neighbourPool)
export function offerRow(userId, rolls, offers, choice, now, origin, lived = null, pool = []) {
  const row = rolls.residents.find((entry) => entry.id === choice);
  const { homeFamily, ...offer } = offers[choice];
  const record = aimNextTo({ ...offer, start: null, home: null, rarity: row.rarity, source: OWNED_SOURCE_DAILY, collected: now }, pool);
  return [userId, JSON.stringify(record), record.looks, row.rarity, OWNED_SOURCE_DAILY, JSON.stringify(row.perk), row.temperament, now, origin, JSON.stringify(rollPerks(record.looks, row.rarity, record.exotic || null, { values: freshRng() })), puzzleHomeOf(homeFamily ?? lived, record.looks), rollLike(record.looks)];
}
