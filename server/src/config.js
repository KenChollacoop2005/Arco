export const SITE_ORIGIN = 'https://kenchollacoop2005.github.io'; // the only public origin allowed
export const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/; // local dev pages
export const MAX_BODY_BYTES = 65536; // largest request body read
export const MAX_LAYOUT_BYTES = 49152; // largest stored layout JSON

export const RENAME_WAIT_MS = 86400000; // one username change per this long
export const PASSWORD_TICKET_MS = 300000; // a checked current password stays good this long
export const PASSWORD_MIN = 8; // shortest password
export const PASSWORD_MAX = 200; // longest password hashed

export const PBKDF2_ITERATIONS = 10000; // about 6 ms in workerd, free plan budget
export const PBKDF2_HASH = 'SHA-256'; // PBKDF2 and pepper hash
export const HASH_BITS = 256; // derived key length
export const SALT_BYTES = 16; // random salt per user
export const TOKEN_BYTES = 32; // random session token length
export const SESSION_DAYS = 60; // session lifetime
export const DAY_MS = 86400000; // one day in milliseconds

export const RATE_LIMITS = { signup: { count: 5, windowMs: 3600000 }, signin: { count: 10, windowMs: 600000 }, recover: { count: 10, windowMs: 600000 }, feedback: { count: 6, windowMs: 3600000 }, error: { count: 20, windowMs: 3600000 } }; // attempts per window per address
export const RECOVER_TICKET_MS = 300000; // a checked recovery code stays good this long
export const FEEDBACK_MAX = 2000; // longest bug report or idea, characters
export const FEEDBACK_KINDS = ['bug', 'idea', 'error']; // feedback types; error is sent by the page itself
export const ERROR_KIND = 'error'; // automatic error reports, never linked to an account
export const FEEDBACK_TAB = /^[a-z-]{1,20}$/; // tab name sent with feedback
export const FEEDBACK_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/; // site version sent with feedback

export const LEADERBOARD_TOP = 10; // rows shown above your own rank
export const VERIFIED = { unchecked: 0, match: 1, mismatch: -1 }; // results verified flag values
export const RESCORE_SETTING = 'RESCORE_SUBMITS'; // Worker setting: store (default), log (keep the sent score) or off
export const RESCORE_MODES = { store: 'store', log: 'log', off: 'off' }; // what a Daily submit does with its own score
export const PUZZLE_CACHE_S = 3600; // edge cache for fetched daily files

export const SYNC_KINDS = { collection: { cap: 200, itemBytes: 2048 }, residents: { cap: 100, itemBytes: 4096 } }; // synced lists: live items and bytes per item
export const SYNC_ID_MAX = 120; // longest synced item id
export const SYNC_BODY_BYTES = 393216; // largest sync request body
export const SYNC_TOMBSTONE_DAYS = 180; // deletions kept this long for other devices
export const SERVER_RESIDENT_FIELDS = { rarity: 'common', event: null, heldItem: null }; // stored until the server grants others

export const SHOWCASE_MAX = 3; // pinned badges per player
export const RECENT_DAILIES = 7; // dailies listed on a profile
export const WIN_PERCENT = 100; // a Daily is a win at par or better
export const PAR_PERCENT = 100; // what an overridden result counts as in stats
export const AVERAGE_BOARD_MIN = 10; // dailies needed for the average board
export const AVATAR_NAME_MAX = 40; // longest avatar resident name
export const AVATAR_LOOKS_MAX = 4294967295; // looks seeds are 32 bit
export const FRAMED_RARITIES = ['rare', 'landmark', 'exotic']; // owned resident rarities that frame the avatar; Common keeps the plain frame
export const ALL_TIME_BOARDS = ['streak', 'wins', 'average']; // all-time board kinds
export const FRIENDS_MAX = 100; // players on one friends list
export const BOARD_OFFSET_MAX = 100000; // deepest board page start
export const BADGE_STYLES = ['stamp', 'sticker', 'seal', 'pin', 'bag']; // badge looks; unknown ones read as stamp
export const STICKER_BAG = 'sticker-bag'; // the sticker bag badge id
export const BADGE_NAMES = { [STICKER_BAG]: 'High Ground' }; // shown names set here instead of in the badges table; a rename is this line
export const EXCLUSIVE_BADGES = { creator: [2], 'player-one': [1], [STICKER_BAG]: [1, 2, 3, 4] }; // badge id to the player ids that may hold it; the bag: every account on Dec 16 2026
export const RELEASE_BADGE = 'groundbreaker'; // granted at sign up while the release window is open
export const RELEASE_BADGE_UNTIL = ''; // last Eastern date of the window, YYYY-MM-DD; empty means open
export const MAKEOVER_BADGE = 'home-makeover'; // earned by placing a made-over Studio or Home before the public beta
export const MAKEOVER_CLOSED = 'closed'; // value of the MAKEOVER_BADGE Worker secret that ends new grants; unset means open

// Collection and Arcology (0.4): the Worker's mirror of the site's draft numbers, one source
export {
  DAILY_RARITY_ODDS, DAILY_RARITY_HARD_FACTOR, RARITY_EXTRAS, DEMANDING_DREAM_FLOORS, OFFER_BASE, OFFER_HAPPY_BONUS, OVER_PAR_MULTIPLIER,
  DELIVERY_CHANCE, PERK_TYPES, PERK_MAGNITUDE, TEMPERAMENTS, COMMON_TEMPERAMENT, COMMON_DEPART_SHARE, COMMON_DEPART_MIN, DELIVERY_RARITY_ODDS,
  DELIVERY_FAMILIES, PIECE_QUIRKS, PIECE_QUIRK_CHANCE, OWNED_CAPS, OWNED_SOURCE_DAILY,
  ARCOLOGY_RENT, RENT_FULL_PERCENT, RENT_DROP_PER_POINT, RENT_FLOOR_PERCENT, RENT_BONUS_PERCENT, RENT_LEAST, ARCOLOGY_RENT_PERK_STEP, ARCOLOGY_RENT_PERK_LIMIT, ARCOLOGY_BRICKS_PER_CELL, ARCOLOGY_UTILITY_FAMILIES,
  ARCOLOGY_UTILITY_PER_CELL, ARCOLOGY_SHELTER_PER_SLOT, ARCOLOGY_OWNED_PRICE, ARCOLOGY_BASE_BRICKS, ARCOLOGY_BASIC, ARCOLOGY_HALF_SHARE, ARCOLOGY_PLAN_BYTES,
  ARCOLOGY_WIRE_BUDGET, ARCOLOGY_PUMP_HEAD, PERKS, PERK_DRAW, PERK_SCALE, PERK_LUCK_REPEAT, PREFERENCE_CHANCE, AMENITY_FUNCTION_CHANCE,
  AMENITY_STRENGTH, AMENITY_FUNCTIONS, SPECIAL_MODULES, SPECIAL_CHANCE, DEFAULT_RESIDENT_RARITY,
  ARCOLOGY_SLOT_DEMAND, ARCOLOGY_WATER_SUPPLY, ARCOLOGY_POWER_SUPPLY, ARCOLOGY_CORE, ARCOLOGY_CORE_SUPPLY, ARCOLOGY_SOURCE_BRICKS,
  ARCOLOGY_SCRAPPY_SUPPLY, ARCOLOGY_SCRAPPY_BRICKS, ARCOLOGY_MID_SUPPLY, ARCOLOGY_MID_BRICKS, ARCOLOGY_HIGH_SUPPLY,
  ARCOLOGY_DECOR_BRICKS, PLOT_TYPES, CROP_STARTERS, CROP_ROWS, CROP_CHANCE, CROP_PITY_TRIES, LIGHT_ENCLOSED_SIDES,
  RESIDENT_LIKE_CHANCE, RESIDENT_LIKE_TIERS, RESIDENT_LIKE_BOOST,
} from '../../js/config.js';
export const VISITOR_SOURCES = ['infinite', 'sandbox']; // synced residents that stay visitors; Daily ones are owned
