import { COMMUNITY_PEOPLE_FROM, DAILY_NEED_SHARE_AFTER, DAILY_POWER_FIX_AFTER, DAILY_GLARE_SIGHT_AFTER, DAILY_CABLE_CLUTTER_AFTER, DAILY_POWER_SUM_AFTER, OLD_FLOOR_UNTIL } from '../config.js';
import { FLOOR_RULES, floorRuleOn } from './residents.js';

export const FLOOR_LIVE_FROM = '2026-12-24'; // floor rule went live mid Daily (push 11:12 Eastern)

// Day after a YYYY-MM-DD date
const dayAfter = (day) => new Date(Date.parse(`${day}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);

// Daily scoring rule versions, oldest first; add a row per rule change
// from: first Daily date; code: commit that scored it, when current code cannot
export const SCORE_RULES = [
  { from: '2026-11-19', name: 'first-dailies', code: 'd3e2e89', floorRule: FLOOR_RULES.lowest, note: 'tanks, springs, pump rooms and roofs made water' },
  { from: '2026-12-05', name: 'water-sources', floorRule: FLOOR_RULES.lowest, note: 'Run F4L: only wells, rain catchers and the Core make water' },
  { from: COMMUNITY_PEOPLE_FROM, name: 'community-people', floorRule: FLOOR_RULES.lowest, note: 'community wants count people (dated in the scorer)' },
  { from: dayAfter(DAILY_NEED_SHARE_AFTER), name: 'need-share', floorRule: FLOOR_RULES.lowest, note: 'extra wants leave basic needs alone (dated in the scorer)' },
  { from: dayAfter(DAILY_POWER_FIX_AFTER), name: 'power-fix', floorRule: FLOOR_RULES.lowest, note: 'power no longer passes along relay chains (dated in the scorer)' },
  { from: dayAfter(DAILY_GLARE_SIGHT_AFTER), name: 'glare-sight', floorRule: FLOOR_RULES.lowest, note: 'a solid piece screens a floodlight (dated in the scorer)' },
  { from: dayAfter(DAILY_CABLE_CLUTTER_AFTER), name: 'cable-clutter', floorRule: FLOOR_RULES.lowest, note: 'Cable clutter judged by nearby wires (dated in the scorer)' },
  { from: FLOOR_LIVE_FROM, name: 'floor-rule', floorRule: FLOOR_RULES.covered, deployDay: true, note: 'Run M9: a home counts as every floor it covers; Run M9A keeps listed accounts on the lowest floor until OLD_FLOOR_UNTIL, Run M10A makes their Floor N or lower strict from OLD_LOW_ALL_FROM' },
  { from: dayAfter(DAILY_POWER_SUM_AFTER), name: 'power-sum', floorRule: FLOOR_RULES.covered, note: 'Run M11B: every drawn wire into a powered piece adds its supply (dated in the scorer)' },
];

// Rule version a Daily of this date was scored under
export function scoreRulesOn(day, oldFloor = false) {
  const row = [...SCORE_RULES].reverse().find((entry) => typeof day === 'string' && day >= entry.from) || SCORE_RULES[0];
  const floorRule = row.floorRule === FLOOR_RULES.covered ? floorRuleOn(oldFloor, day) : row.floorRule;
  // Deploy day: a result may predate the deploy, so either floor rule
  const alsoFloor = row.deployDay && day === row.from ? (floorRule === FLOOR_RULES.covered ? FLOOR_RULES.lowest : FLOOR_RULES.covered) : null;
  // Strict low days: a stored result was sent under the live covered rule before Run M10A was deployed (verify only)
  const storedFloor = floorRule === FLOOR_RULES.lowestAll ? FLOOR_RULES.covered : null;
  return { ...row, floorRule, alsoFloor, storedFloor, oldFloorUntil: OLD_FLOOR_UNTIL };
}
