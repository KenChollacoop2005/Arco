// Grid
export const CELL_MM = 25; // cell width
export const STORY_MM = 25; // story height
export const PLINTH_DIAMETER_CELLS = 12; // plinth width in cells
export const MAX_MODULE_STORIES = 4; // tallest single module
export const MAX_MODULES = 220; // performance cap

// Budget modes
export const BUDGET_HARD_CAP = 400; // most modules a structure may ever hold
export const BUDGET_CUSTOM_MIN = 10; // smallest custom module cap
export const BUDGET_CUSTOM_DEFAULT = 120; // custom cap when none is typed
export const FANTASY_GROW = [8, 30]; // fewest and most modules one fantasy Grow adds

// Grow here tool
export const GROW_ZONE_CELLS = { S: 2, M: 3, L: 4 }; // zone radius in cells per size stop
export const GROW_ZONE_DEFAULT = "M"; // size stop the slider starts on
export const GROW_ZONE_COLOR = 0xa8e6b8; // pastel green zone sphere
export const GROW_ZONE_OPACITY = 0.28; // zone sphere see-through share

// Collection showroom
export const SHOWROOM_IDLE_MS = 3000; // pause before the view eases home
export const SHOWROOM_EASE_MS = 900; // time to ease back to the default angle
export const SHOWROOM_SPIN = 1; // turn speed, one turn in about 60 s

// Opening structure
export const OPENING_UNIT_MIN = 12; // fewest opening modules
export const OPENING_UNIT_MAX = 30; // most opening modules

// Build animation
export const BUILD_MS_PER_MODULE = 350; // one module build time
export const BUILD_TOTAL_MS = 3600; // whole structure stagger span
export const BUILD_STAGGER_MAX_MS = 70; // longest gap between modules

// Stability
export const STABILITY_MARGIN = 1.5; // support inset in mm

// Printability, Bambu Lab A1 Mini
export const BED_MM = 180; // build volume edge
export const MAX_OVERHANG_DEG = 45; // steepest overhang from vertical
export const MAX_BRIDGE_MM = 20; // longest flat bridge
export const MIN_WALL_MM = 1.2; // thinnest wall
export const MIN_BED_CONTACT_MM2 = 60; // smallest flat base area

// Connectors
export const CONNECTOR_CLEARANCE_MM = 0.2; // gap between mating faces
export const CLEARANCE_MIN_MM = 0.05; // lowest clearance setting
export const CLEARANCE_MAX_MM = 0.5; // highest clearance setting
export const CLEARANCE_STEP_MM = 0.05; // clearance setting step
export const RAIL_OFFSET_MM = 6.25; // rail center from face center
export const RAIL_NECK_MM = 4; // dovetail width at face
export const RAIL_DEPTH_MM = 2.5; // dovetail depth
export const RAIL_FLANK_DEG = 30; // flank undercut angle
export const RAIL_LEAD_MM = 0.8; // rail end chamfer
export const PEG_SIZE_MM = 8; // peg square width
export const PEG_LENGTH_MM = 8; // peg length
export const SOCKET_CHAMFER_MM = 0.4; // socket mouth chamfer
export const SIDE_CLEAR_MM = 3; // setback for parts without rails
export const DOCK_LIP_MM = 1.6; // slot floor a bridge rail lands on
export const DOCK_HEAD_MM = [5, 8]; // bridge end block length and height
export const COUPON_DEPTH_MM = 16; // fit test block depth
export const COUPON_HEIGHT_MM = 12; // fit test block height
export const COUPON_SOCKET_BACK_MM = 6; // coupon socket center from the back

// Export plates
export const PLATE_GAP_MM = 4; // spacing between packed parts
export const PLATE_EDGE_MM = 3; // margin at plate edge

// Physics
export const PHYSICS_GRAVITY = 9.81; // gravity in cells per second squared
export const PHYSICS_FRICTION = 0.6; // contact friction
export const PHYSICS_STEP_S = 1 / 120; // simulation step
export const PHYSICS_CONTACT_HZ = 60; // contact stiffness, engine default 30
export const PHYSICS_SETTLE_S = 4; // test simulation length
export const PHYSICS_RUN_MAX_S = 30; // longest run in the browser
export const PHYSICS_MOVE_TOL_CELLS = 0.12; // drift counted as falling

// Camera
export const CAMERA_AZIMUTH_DEG = 35; // three quarter view yaw
export const CAMERA_ELEVATION_DEG = 28; // three quarter view pitch
export const CAMERA_FIT_PADDING = 1.18; // space around the model
export const CAMERA_RISE_RATE = 3.2; // target follow speed
export const CAMERA_ZOOM_MIN = 0.35; // furthest zoom factor
export const CAMERA_ZOOM_MAX = 9; // closest zoom factor

// Effects
export const SMOKE_PARTICLES_MAX = 160; // smoke particle cap
export const SMOKE_PER_EMITTER = 5; // smoke puffs alive per stack
export const STEAM_PER_EMITTER = 4; // steam wisps alive per vent
export const SMOKE_LIFE_S = [5, 8]; // smoke puff life range
export const STEAM_LIFE_S = [2, 3.4]; // steam wisp life range
export const SMOKE_RISE_MM = [22, 34]; // smoke rise over its life
export const STEAM_RISE_MM = [10, 16]; // steam rise over its life
export const SMOKE_DRIFT_MM = 9; // smoke sideways drift over its life
export const SMOKE_SIZE_MM = [2.5, 9]; // smoke puff size, born to faded
export const STEAM_SIZE_MM = [1.6, 5]; // steam wisp size, born to faded
export const SMOKE_ALPHA = 0.16; // smoke puff peak opacity
export const STEAM_ALPHA = 0.12; // steam wisp peak opacity
export const DRIPS_PER_FALL = 2; // droplets per falling sheet
export const DRIPS_MAX = 24; // droplet cap
export const DRIP_CYCLE_S = [2.5, 6]; // seconds between droplets, per droplet
export const DRIP_LIFE_S = 0.5; // droplet flight time
export const DRIP_SPEED_MM = 9; // droplet sideways speed, mm per second
export const DRIP_GRAVITY_MM = 60; // droplet fall, mm per second squared
export const DRIP_SIZE_MM = 0.7; // droplet size
export const DRIP_ALPHA = 0.5; // droplet opacity
export const PARTICLE_LIGHT_SHARE = 0.4; // share of particles kept on the light preset
export const TURBINE_RPM = 22; // rotor speed
export const TARP_SWAY_MM = 0.5; // tarp sway size

// Time of day, visual only
export const TIMES = ["day", "dusk", "night"]; // slider stops, left to right
// Per time: key colour, key strength, key direction, sky colour, ground colour, fill strength
export const DUSK_LIGHT = [
  0xffa25e,
  2.3,
  [-0.9, -0.32, 0.26],
  0x7f93c4,
  0x6b5448,
  0.95,
];
export const NIGHT_LIGHT = [
  0x8ea6dc,
  0.42,
  [0.35, -0.55, 0.75],
  0x26314f,
  0x15171d,
  0.42,
];
export const WINDOW_GLOW = { day: 0, dusk: 0.55, night: 1 }; // window and lamp glow strength by time
export const WINDOW_LIT_SHARE = 1; // share of windows lit at full power
export const WINDOW_DAY_GLOW = 0.12; // faint warm window tint in daylight, share of the night glow
export const WINDOW_WARM = [
  [1, 0.72, 0.4],
  [1, 0.84, 0.58],
]; // window glow colour range, linear
export const WINDOW_GLOW_STRENGTH = 1.6; // window emissive strength at night
export const SIGN_GLOW_STRENGTH = 0.55; // amenity sign glow, share of its colour
export const LAMP_GLOW_STRENGTH = 2.4; // lamp bulb emissive strength at night
export const LAMP_DAY_GLOW = 0.5; // lamp bulb glow share in daylight
export const LAMP_WARM = [1, 0.74, 0.28]; // powered lamp and beacon glow colour, linear
export const LAMP_OFF_SHADE = 0.32; // unpowered lamp head brightness, share of its colour
export const FLICKER_SHARE = 0.5; // power share under which lit windows flicker
export const FLICKER_PERIOD_S = [1.6, 4.5]; // seconds between flicker dips, per window
export const FLICKER_OFF_SHARE = 0.14; // share of each period a window is out
export const BEACON_PERIOD_S = 1.8; // beacon blink cycle
export const BEACON_ON_SHARE = 0.35; // share of the cycle a beacon is lit
export const POOL_RADIUS_MM = 26; // lamp light pool radius on the ground
export const POOL_STRENGTH = { day: 0, dusk: 0.35, night: 0.8 }; // light pool opacity by time
export const NIGHT_POINT_LIGHTS = 4; // real point lights at the brightest lamp clusters
export const POINT_LIGHT_STRENGTH = 900; // point light intensity at night
export const POINT_LIGHT_REACH_MM = 110; // point light distance
export const POINT_CLUSTER_MM = 60; // lamps within this join one cluster

// Lights from power and light pieces
export const LIGHT_DEMAND = {
  lamppost: 0.25,
  floodlight: 0.25,
  beacon: 0.25,
  stringlights: 0.25,
}; // power per light
export const LIGHT_RADIUS_CELLS = {
  lamppost: 2,
  floodlight: 3.5,
  stringlights: 1.5,
}; // outdoor light reach in cells
export const STRING_LIGHTS_MAX = 4; // most string light runs per structure
export const STRING_LIGHTS_CHANCE = 0.4; // chance a free line hook starts a run
export const STRING_LIGHTS_SAG = [0.06, 0.12]; // string light sag, share of the span
export const STRING_BULB_GAP_MM = 3; // spacing of bulbs along a run
export const STRING_BULB_MM = 0.55; // bulb radius

// Side drawers

// Toggles
export const LIGHT_CORES_MAX = 4; // cores at or under this: light preset
export const LIGHT_MEMORY_GB_MAX = 4; // memory at or under this: light preset

// Stream on the plinth
export const STREAM_CHANCE = 0.35; // share of seeds with a stream
export const STREAM_LENGTH = [6, 12]; // stream length range in cells, from the rim upstream
export const STREAM_CHANNEL_MM = 14; // stream channel width
export const STREAM_SINK_MM = 3.4; // stream water surface under the deck

// Analysis
export const EXPOSURE_REACH_CELLS = 4; // free cells counted in front of a face

// Strings: physical ports
export const PORT_RAY_OUT_MM = 14; // probe starts this far outside the cell edge
export const PORT_RAY_IN_MM = 13; // probe reaches this far inside the cell edge
export const PORT_RAY_STEP_MM = 0.25; // probe step before refining
export const PORT_TRIES = 8; // seeded spots tried per port
export const PORT_FRONT_MM = 2; // space a port needs in front of it
export const EXTRA_PORT_SHARES = [0.6, 0.3, 0.1]; // base set, one extra, one extra of each
export const EXTRA_POWER_SHARE = 0.5; // chance a single extra port is power, else water
export const PASS_THROUGH_SHARE = 0.25; // share of pass-through candidates that get one
export const PASS_POWER_SHARE = 0.5; // chance a pass-through carries power, else water
export const PORT_FALLBACK_TRIES = 48; // wider tries when a needed port type is missing
export const PORT_FALLBACK_ALONG = [0.1, 0.9]; // spot along a cell edge for fallback tries, share

// Strings: water
export const WATER_QUARTERS = 4; // units are counted in quarters inside the solver
export const WATER_STEP = 0.5; // water and power split between branches in steps of this
export const GRAVITY_HEAD = 3; // head of gravity water, which cannot climb
export const HEAD_PER_CELL = 1; // head spent per cell of level pipe
export const HEAD_PER_STORY_UP = 2; // head spent per story of rise; falling is free
// Water rows: own supply in units (only wells and rain make water), head (null is gravity), throughput (null is none)
export const WATER_SOURCES = {
  rain: [1, null, null],
  spring: [0, null, null],
  tank: [0, null, null],
  roof: [0, null, null],
  pumptank: [0, 8, 6],
  smallpump: [0, 9, 6],
  plantpump: [0, 9, 6],
  pumproom: [0, 20, 12],
  well: [3, 6, 3],
};
export const SOURCE_FAMILIES = {
  raincatcher: "rain",
}; // families that are gravity sources
export const STORE_FAMILIES = {
  spring: "spring",
  tank: "tank",
}; // families that pass water on and make none
export const WATER_SOURCE_FAMILIES = ["well", "raincatcher"]; // the only modules that make water; the Arcology Core too
export const PUMP_KINDS = {
  pumptank: "pumptank",
  smallpump: "smallpump",
  plant: "plantpump",
  pumproom: "pumproom",
  well: "well",
}; // family to pump row
export const DEMAND_PER_CELL = {
  farm: 0.5,
  planter: 0.5,
  greenhouse: 0.5,
  planted: 0.5,
}; // crop beds, units per footprint cell
export const DEMAND_PER_MODULE = {
  housing: 0.25,
  studio: 0.25,
  penthouse: 0.25,
  shacks: 0.25,
  flared: 0.25,
  garden: 0.5,
}; // homes and pools, units per module
export const HUB_INPUTS = 2; // most pipes into one pump or main
export const BASIN_INPUTS = 2; // most pipes into one consumer
export const TRICKLE_ON = false; // surplus falls to lower basins as drawn sheets

// Strings: geometry
export const PIPE_MAX_MM = 8 * 25; // longest pipe, port to port
export const PIPE_RADIUS_MM = 0.85; // pipe radius
export const PIPE_GAP_MM = 0.5; // gap between a pipe and the surface it follows
export const PIPE_CROSS_MAX_MM = 3 * 25; // longest free span across a gap between masses
export const PIPE_CROSS_FACING = 0.5; // a gap span leaves and meets each wall at least this square on
export const BODY_MIN_MM = 8; // solids thinner than this in plan are protrusions pipes may pass
export const STRING_CLEAR_MM = 0.3; // strings keep this far from collider boxes
export const WIRE_MAX_MM = 6 * 25; // longest power wire, port to port
export const LINE_MAX_MM = 3 * 25; // longest plain line, port to port
export const WIRE_SAG = [0.05, 0.13]; // wire sag at mid span, share of the span
export const LINE_SAG = [0.03, 0.08]; // plain line sag at mid span, share of the span
export const CURVE_STEPS = 10; // straight pieces per hanging string
export const CURVE_LIGHT_STEPS = 4; // pieces per hanging string on weak devices
export const WIRE_OUT_MM = 1.2; // cable ends this far off the bracket

// Ports: stems out past the wall
export const PORT_PAST_MM = 1; // stem ends this far past the outer wall face
export const PORT_STEM_MAX_MM = 25; // longest stem of a hand-made port, deep in a recess
export const PORT_STEM_SLACK_MM = 0.5; // a placed stem may end this much further past its wall
export const PORT_SIDE_SLACK_MM = 0.5; // body boxes this close beside a port count
export const PORT_END_SNAP_MM = 0.05; // a line end this close to a port moves to its stem tip
export const PORT_STEM_MM = 1.3; // port stem radius
export const PORT_SKIN_MM = 2.4; // widest skin on a stem end, shown size
export const PORT_SKIN_DEPTH_MM = 0.6; // skin thickness past the stem end
export const PORT_SEAT_MM = 0.8; // solid wall must lie this close under a stem foot
export const PORT_SEAT_RIM_MM = 0.1; // solid wall kept round a stem foot

// Strings: lines drawn by hand
export const WIRE_BUDGET_CELLS = 8; // wire length from the last source or relay, cells
export const WIRE_BENDS = 4; // most pivots on one wire
export const LINE_BUDGET_CELLS = 3; // plain line length, cells
export const LINE_BENDS = 2; // most pivots on one plain line
export const PIPE_LENGTH_CELLS = 12; // longest pipe, cells
export const PIPE_BENDS = 6; // most pivots on one pipe
export const WIRE_CUT_MM = 2.5; // a wire may graze a body up to this deep
export const PIPE_CUT_MM = 0.6; // a pipe may graze a body up to this deep
export const PIPE_SURFACE_MM = 3.5; // a pipe run keeps within this of a surface
export const PIPE_HOP_SAG = 0.015; // sag of a pipe hop at mid span, share of the span
export const DRAW_SAMPLE_MM = 0.5; // sample spacing along a drawn segment
export const PIVOT_OFF_MM = 1.2; // ghost pivot sits this far off the surface
export const WIRE_PIVOT_OFF_MM = 0.5; // a hand-drawn wire pivot sits this close to the surface
export const AXIS_TOL_MM = 0.05; // a pipe run may drift this far off its axis
export const TILT_SLOPE = 0.3; // rise over run past this tints a pipe as up or down
export const SURFACE_STEP_MM = 0.5; // ring spacing when seeking the real wall near a point
export const DRAWABLE_MM = PIVOT_OFF_MM + PIPE_SURFACE_MM; // a pivot a hand could place sits this close to a wall
export const CORNER_SNAP_MM = 1.5; // a pivot this close to a wall edge wraps it
export const CORNER_PROBE_MM = 0.6; // depth under the face where the edge is sought
export const CORNER_STEP_MM = 0.25; // search step toward a wall edge
export const CORNER_NORMAL_MIN = 0.9; // faces this square to an axis can wrap
export const CORNER_STUB_MM = 6; // preview stub drawn round the corner
export const PASS_LOW_MM = 3.2; // parts this low or lower never block a line
export const PASS_SLAB_MM = 3.5; // slabs this thin a line passes through, with a collar
export const PASS_SLAB_SPAN_MM = 8; // a slab spans at least this in plan
export const BODY_TALL_MM = 12.5; // parts this tall make up the main body
export const COLLAR_END_MM = 1.5; // no collar this close to a pipe end
export const PASS_PROTRUDE_MM = 4; // parts sticking out less than this past the body never block a line
export const PORT_TIP_NEAR_MM = 2; // a pivot or pipe point this close to a port's stem counts as on a surface
export const PIPE_AXIS_SNAP = 0.2; // drawn pipe snaps straight this close, length share

// Strings: pair caps, counted both ways between the same two ports
export const MAX_WIRES_PER_PAIR = 2; // most power wires between two ports
export const MAX_PIPES_PER_PAIR = 1; // most pipes between two ports
export const MAX_LINES_PER_PAIR = 1; // most plain lines between two ports

// Strings: power
export const POWER_ROOMS = ["powerroom"]; // families wires fan out from

// Strings: plain lines and decor
export const LINE_RISE_MM = 0.6 * 25; // most height difference along a clothesline
export const CLOTHESLINES_MAX = 36; // most clotheslines per structure
export const LAUNDRY_GAP_MM = [2.6, 5.5]; // spacing of laundry along a line
export const LAUNDRY_CHANCE = 0.7; // chance a spot on the line has laundry
export const LAUNDRY_SIZE_MM = [
  [1.4, 3],
  [1.8, 3.6],
]; // laundry width range, drop range
export const LAUNDRY_COLORS = [
  0xe4ded0, 0x9b3d3d, 0x3d5e8a, 0xd9b44a, 0x6f8f5e, 0xc4c4c4, 0xb86040,
]; // washing colors
export const TARP_REACH_MM = 2.3 * 25; // longest tarp edge
export const TARP_RISE_MM = 25; // most height difference between tarp corners
export const TARP_MIN_AREA_MM2 = 60; // smallest tarp in plan
export const TARPS_MAX = 6; // most tarps per structure
export const TARP_COLORS = [0xb5694a, 0xc9a23f, 0x5f9c95]; // terracotta, mustard, faded teal

// Power: units, reach and throughput
// Power sources: supply in units, reach in cells
// Turbine and solar rows: generator guess and reach
export const POWER_SUPPLY = {
  turbine: [2, 6],
  solar: [1, 6],
  generator: [6, 8],
  wheel: [3, 6],
  wheelup: [0, 6],
};
export const FIRST_FLOOR = 1; // the floor resting on the plinth
// Supply by floor, [floor, units], interpolated
export const TURBINE_FLOOR_SUPPLY = [
  [1, 1],
  [2, 1.5],
  [3, 2],
  [5, 2.5],
  [7, 3],
];
export const SOLAR_FLOOR_SUPPLY = [
  [1, 0.5],
  [2, 0.5],
  [3, 1],
  [4, 1],
  [6, 1.5],
];
export const FLOOR_SUPPLY_STEP = 0.5; // floor supply rounded down to this
export const WHEEL_PER_UNIT = 1; // elevated wheel power per unit of gravity water through it
export const WHEEL_UP_CAP = 3; // most power one elevated wheel makes
// Power relays: reach in cells, throughput in units
export const POWER_RELAYS = { powerroom: [12, 8], junction: [6, 3] };
// Power demand per module
export const POWER_DEMAND = {
  housing: 0.5,
  studio: 0.5,
  penthouse: 0.5,
  shacks: 0.5,
  flared: 0.5,
  smokestack: 1,
  chimney: 1,
  cooling: 1,
  tankfarm: 1,
  smallpump: 0.5,
  pumptank: 0.5,
  plantpump: 0.5,
  pumproom: 1,
  well: 0.5,
  hall: 0.5,
  shop: 0.5,
};
export const POWER_FANOUT = [1, 3]; // children a source or relay feeds, seeded
export const POWER_CHILD_FANOUT = [0, 3]; // children a fed consumer passes power on to, seeded
export const MAX_CHAIN_LINKS = 2; // most one-in-one-out links in a row
export const REJOIN_CHANCE = 0.25; // share of branch ends that rejoin a relay higher up
export const POWER_SHORT_REACH = 4; // cells past the reach searched to report a shortfall
export const POWER_JITTER = 0.15; // seeded cells added to a link cost, for variety
export const POWER_OVERBOOK = 1.5; // a tree wires up to this many times its supply; the rest report source empty

// Wires: routing and hang
export const WIRE_SPAN_MAX_MM = 5 * 25; // longest free span between brackets
export const WIRE_SPAN_FACING = 0.1; // a span leaves and meets each bracket at least this square on
export const WIRE_SLACK = [0.015, 0.045]; // extra cable over the route length, share
export const WIRE_CABLES = [1, 3]; // cables strung on one link; the pair cap trims the rest
export const WIRE_BUNDLE_MM = 0.9; // spacing of cables sharing a conduit
export const WIRE_SAMPLE_MM = 1.5; // sample spacing along a conduit check
export const CATENARY_STEPS = 16; // straight pieces per free span

// Residents: rolls and want, hate and dream parameters
export const RESIDENT_WANTS = [1, 4]; // wants per resident
export const RESIDENT_HATES = [0, 2]; // hates per resident
export const RESIDENT_DREAM_CHANCE = 0.5; // share of residents with a dream
export const RESIDENT_ROLL_TRIES = 40; // draws tried before a roll gives up on a slot
export const HIGH_FLOOR = [3, 5]; // high up: home on this floor or higher
export const LOW_FLOOR = [1, 2]; // low down: home on this floor or lower
export const HEIGHTS_FLOOR = [3, 4]; // hates heights: home above this floor
export const INDUSTRY_CELLS = [2, 3]; // away from or near industry: within this many cells
export const DISPOSAL_CELLS = [2, 3]; // near disposal: within this many cells
export const AMENITY_STEPS = [6, 12]; // near an amenity: walking steps
export const LONG_WALK_STEPS = [8, 14]; // long walk: more steps than this to the plinth
export const WALKING_ENABLED = false; // walking traits, drawer and layer; off for now
export const AMENITY_NEAR_CELLS = 4; // near an amenity: straight-line cells while walking is off
export const CROWDING_HOMES = [2, 3]; // crowding: more adjacent homes than this
export const TALL_FLOORS = [4, 6]; // dream: building with at least this many floors
export const EXTRA_SUPPLY = 0.5; // extra water or power: units above the home's demand
export const OUTWARD_REACH_CELLS = 4; // a side face looks out when this many cells are free
export const NOISY_FAMILIES = ["generator", "powerroom", "pumproom"]; // noise when adjacent
export const BRIDGE_FAMILIES = ["walkway", "bridge", "gantry"]; // join masses, never part of one
export const OPEN_TOP_FAMILIES = ['balcony', 'terrace', 'patio', 'garden', 'vent', 'skylight', 'antenna', 'planter', 'smokestack', 'pipes', 'cooling', 'farm', 'market', 'planted', 'smallpump', 'powerroom', 'spring', 'raincatcher', 'well', 'shrine', 'playground', 'teahouse', 'lookout', 'lamppost', 'floodlight']; // measured: no full wall and nothing stacks, so a bridge arch may carry them
export const OPEN_TOP_BASICS = ['farm', 'plot', 'hydro', 'hydrofull', 'pump', 'relay', 'scrapsolar', 'scrapwater', 'scraplamp']; // Arcology basic bodies measured open the same way
export const RESIDENT_RECORD_VERSION = 1; // resident record format
export const RESIDENT_RARITIES = ["common", "rare", "landmark", "exotic"]; // resident rarity tiers; only the server grants above common
export const RARITY_COLOURS = { common: "#7f7d78", rare: "#3d6fd1", landmark: "#b97a0c", exotic: "#c4513a" }; // concrete grey, blueprint blue, deep marigold, brick red; 3:1 on paper and dark
export const TIER_COLOURS = { 1: "#7aa04a", 2: "#3e9488", 3: "#8a6a4a", 4: "#a24d84", 5: "#5b4fa8" }; // crop tiers: leaf green, teal, soil brown, plum, violet; kept apart from the rarity colours
export const DEFAULT_RESIDENT_SOURCE = "daily"; // source of residents saved before the field
export const DEFAULT_RESIDENT_COLLECTED = Date.UTC(2026, 10, 30, 6, 41); // collected time before the field: Nov 30 2026 01:41 Eastern
export const DEFAULT_RESIDENT_RARITY = "common"; // rarity when none is stored
export const RESIDENT_TAG_MAX = 40; // longest event, source or held item id
export const HAPPY_SEGMENTS = 5; // happiness meter segments
export const HAPPY_HATE_COST = 0.25; // meter share lost per triggered hate
export const HAPPY_DREAM_GAIN = 0.2; // meter share gained by a met dream
export const HAPPY_SCORE_START = 5; // Arcology happiness score with nothing missing (Run M6)
export const HAPPY_SCORE_WANT = 1; // points each unmet want takes off
export const HAPPY_SCORE_HATE = 1; // points each triggered hate takes off, once per hate
export const HAPPY_SCORE_FILED_MAX = 10; // largest score a filing may claim; rent stops rising at 8
export const HAPPY_BONUS_PIPS = 3; // gold meter pips above the starting score

// Resident figures: architectural scale people
export const FIGURE_HEIGHT_M = [1.55, 1.9]; // seeded standing height range
export const FIGURE_STORY_M = 3; // a story in real metres, sets the figure scale
export const FIGURE_ACCENTS = [
  0xc8553d, 0x2a7ab0, 0xd9a400, 0x3f8f5a, 0x8e5aa8, 0xd97a2b, 0x2f9e9e,
  0xb8486e,
]; // one seeded accent each
export const FIGURE_BODY_COLOR = 0xeeebe3; // matte off-white
export const FIGURE_DARK_COLOR = 0x5d5a55; // hair and small dark parts
export const AVATAR_GREY = 0x9b9994; // default avatar peg body
export const AVATAR_HEIGHT_M = 1.7; // default avatar height, the middle step
export const FIGURE_BOTTOMS = [
  0x3b4250, 0x6b5a48, 0x4f5d4a, 0x7a7266, 0x2f3a4a, 0x8a6f5a, 0x5a4a5e,
  0xa39a8a,
]; // lower body colours
export const FIGURE_ITEM_COLORS = [
  0xc8553d, 0x2a7ab0, 0xd9a400, 0x3f8f5a, 0x8e5aa8, 0x2f9e9e, 0x6b5a48,
  0x3b4250,
]; // hats, bags and props
export const FIGURE_PATTERN_COLORS = [0xf3efe6, 0x2e2d2b, 0xe7c36a]; // stripe and dot colours
export const FIGURE_PATTERN_SHARE = 0.4; // share of residents with a patterned body
export const FIGURE_FEATURE_NONE_SHARE = 0.15; // share with no head feature
export const FIGURE_FEATURE_WEIGHTS = {
  glasses: 0.45,
  sunglasses: 0.45,
  cap: 1,
  beanie: 1,
  bun: 1,
  ponytail: 1,
  headphones: 1,
}; // head feature odds, glasses rarer
export const FIGURE_ACCESSORY_NONE_SHARE = 0.15; // share with no accessory
export const PIN_RISE_MM = 9; // pin height above a home's top
export const PIN_SPREAD_MM = 6; // gap between pins on one home
export const FIGURE_STAND_OUT_MM = 1.5; // figure stands this far out of its wall

// Puzzle points, fixed and never puzzle dependent
export const POINTS = {
  needMet: 10, // a need met
  needMissed: -15, // a need not met
  wantMet: 8, // a want met
  wantMissed: -4, // a want not met
  hateTriggered: -8, // a hate triggered
  dreamMet: 6, // a dream met
  dreamMissed: 0, // a dream missed
  happy: 20, // every want met, no hate, dream met if any
  unusedPiece: 2, // each tray piece left unused
  unusedCap: 10, // most points from unused pieces
  demolition: -3, // each site piece returned to the tray, placed back or not
  siteMove: -1, // each site piece moved or turned, even back to its spot
};

// Puzzles: content rules, site split, tray, par search
// UI scale
export const UI_REF_HEIGHT = 1000; // window height where the UI is full size
export const UI_MIN_SCALE = 0.68; // smallest UI scale, on short windows (0.78 until Run F3: 1366x768 at 125% fell 112 px short)

// Loading card: share of the bar per stage
export const LOAD_WEIGHTS = { puzzle: 0.5, structure: 0.3, shaders: 0.2 };

export const PUZZLE_FORMAT_VERSION = 1; // puzzle file format
export const DAILY_NEED_SHARE_AFTER = '2026-12-15'; // Dailies dated after this judge basic needs without extra wants
export const DAILY_POWER_FIX_AFTER = '2026-12-16'; // Dailies up to this date keep power passing along chains
export const DAILY_POWER_SUM_AFTER = '2026-12-25'; // Dailies up to this date link one drawn wire per powered piece
export const DAILY_CABLE_CLUTTER_AFTER = '2026-12-22'; // Dailies dated after this judge Cable clutter by wires nearby, not a wire on the home
// Old floor rule (lowest floor) for the accounts in Worker setting OLD_FLOOR_ACCOUNTS
export const OLD_FLOOR_SETTING = 'OLD_FLOOR_ACCOUNTS'; // Worker setting: player ids, comma separated
export const OLD_FLOOR_UNTIL = '2026-12-28'; // from this Daily on, every account uses the new floor rule
export const OLD_LOW_ALL_FROM = '2026-12-25'; // from this Daily, old-rule Floor N or lower needs every floor of the home (Run M10A)
export const CABLE_CLUTTER_CELLS = 2; // draft: Cable clutter counts wires within this many cells of the home
export const CABLE_CLUTTER_MIN = 2; // Cable clutter triggers at this many wires nearby
export const DAILY_GLARE_SIGHT_AFTER = '2026-12-20'; // Dailies dated after this let a solid piece screen a floodlight's glare
export const DAILY_WHOLE_UNITS_AFTER = '2026-12-16'; // Dailies after this date show water and power in whole units
export const PUZZLE_UNIT_SCALE = { water: 4, power: 2 }; // shown puzzle units per solver unit: a housing unit needs 1 of each
export const PUZZLE_GENERATOR_VERSION = 11; // puzzle generator rules; 6 adds Daily rarity, 7 the farm want and named Exotics, 8 the water source rule, 9 par as a weekday share of the best, 10 relays never feed their host, 11 floors judged on every floor a home covers
export const DAILY_GRACE_MS = 3600000; // yesterday's Daily is still ranked this long after midnight

// Accounts server: local wrangler dev, or the deployed Worker
export const API_BASE = {
  dev: "http://127.0.0.1:8787",
  production: "https://arco-api.kencho.workers.dev",
}; // local Worker and the deployed one
export const API_DEV_HOSTS = ["localhost", "127.0.0.1"]; // pages served from here use the dev server
export const PUZZLE_BASE_HEADER = "X-Puzzle-Base"; // local page's daily folder, read by the dev Worker only
export const API_TIMEOUT_MS = 8000; // a request gives up after this
export const SESSION_STORE_KEY = "arco.session"; // sign in token in this browser
export const SYNC_CAPS = { collection: 200, residents: 100 }; // most saved modules and residents an account keeps
export const SYNC_TOMBSTONE_KEY = "arco.sync.deleted"; // deletions waiting to reach the account
export const SYNC_TOMBSTONE_DAYS = 180; // deletions kept this long
export const SYNC_DELAY_MS = 2000; // wait after a change before it is sent
export const PUZZLE_MAX_PIECES = 19; // most modules in the answer
export const PUZZLE_ANSWER = {
  density: 0,
  height: 1,
  daring: 1,
  theme: 1,
  services: "high",
  categories: ["nature", "industrial", "walled", "utilities"],
  waterRule: true,
}; // Generate choices for the answer; amenities come only from traits; water from wells and rain catchers only
export const PUZZLE_RESIDENTS = [2, 4]; // residents per puzzle
export const PUZZLE_PRESET_RESIDENTS = [0, 2]; // residents already living in locked homes
export const PUZZLE_REMOVED = [3, 5]; // answer pieces taken off the site into the tray
export const PUZZLE_SPLIT_TRIES = 12; // removal picks tried until the site stands
export const PUZZLE_SITE = [10, 16]; // site modules
export const PUZZLE_TRAY_PIECES = [4, 7]; // tray pieces, decoys included
export const PUZZLE_DECOYS = [1, 2]; // extra tray pieces beside the answer
export const PUZZLE_DECOY_TRIES = 6; // stand-ins tried per decoy before one fits the caps
export const PUZZLE_AMENITY_TYPES = 2; // amenity types a puzzle's wants may name
// Per-kind caps over site and tray
export const PUZZLE_CAPS = {
  water: {
    families: ["tank", "raincatcher", "spring", "well"],
    max: 4,
    perResident: 1,
  },
  pump: { families: ["smallpump", "pumptank", "pumproom"], max: 2 },
  pumproom: { families: ["pumproom"], max: 1 },
  power: { families: ["turbine", "solar", "generator"], max: 3 },
  generator: { families: ["generator"], max: 1 },
  relay: { families: ["powerroom"], flag: "jb", max: 2 },
  industrial: { category: "industrial", max: 2 },
  amenity: { amenity: true, max: 2 },
  light: { families: ["lamppost", "floodlight"], flag: "bc", max: 2 },
};
export const PUZZLE_UTILITY_EXTRA = 4; // utility and industry pieces together at most residents plus this
// Weekly ramp by the puzzle's Eastern date, Monday first: residents, hates per resident, dream chance
export const PUZZLE_WEEK = [
  { residents: 2, hates: [0, 0], dream: 0 },
  { residents: 2, hates: [0, 1], dream: 0 },
  { residents: 3, hates: [0, 1], dream: 0.2 },
  { residents: 3, hates: [0, 1], dream: 0.35 },
  { residents: 3, hates: [1, 1], dream: 0.5 },
  { residents: 4, hates: [1, 2], dream: 0.6 },
  { residents: 4, hates: [1, 2], dream: 1 },
];
export const PUZZLE_DIFFICULTY = ["easy", "easy", "medium", "medium", "medium", "hard", "hard"]; // label per weekday row, Monday first
export const PUZZLE_TRAIT_SHARE = [0.45, 0.85]; // share of traits the answer satisfies
export const PUZZLE_TRAIT_TRIES = 12; // resident rolls tried per answer
export const PUZZLE_REROLLS = 48; // seeds tried before giving up
export const COMMUNITY_PEOPLE_FROM = '2026-12-08'; // first Daily whose community want counts people
export const PAR_STEPS = 200; // hill-climb steps for par
export const PAR_MAX_BUILDS = 120; // most new layouts par may score in all, its main cost
export const PAR_CLIMB_BUILDS = 8; // new structures the random climb may build
export const PAR_RESIDENT_ROUNDS = 4; // passes trying every resident in every home after the climb
export const PAR_REPLANS = 16; // most resident moves per pass that get lines planned again
export const PAR_NEAR_ROUNDS = 3; // spare pieces par may add beside homes, one per round
export const PAR_NEAR_BUILDS = 30; // most structures that pass may score
export const PAR_PRUNE_ROUNDS = 8; // most pieces par may take away after the climb, one per round
export const PAR_PIECE_SHARE = 0.45; // share of steps that move a tray piece
export const PAR_PLACE_TRIES = 16; // spots tried when placing a piece
export const PAR_POINTS = [60, 700]; // healthy par range
export const PAR_START_SHARE = 0.5; // the empty tray scores at most this share of par
export const PAR_SHARE = [0.85, 0.85, 0.9, 0.9, 0.9, 0.95, 0.95]; // draft: par is the lowest sound layout found at or over this share of the search's best, by weekday, Monday first
export const PAR_HATE_EASE = 0.02; // draft: share taken off par per extra hate a rarer resident brings
export const PAR_SHARE_FLOOR = 0.8; // lowest share par may fall to
export const PIECE_ID_BASE = 1000; // ids of placed tray pieces start here
export const PUZZLE_HOME_FALLBACK = ['housing', 'studio']; // an unknown puzzle home is one of these: Housing unit, Studio

// Collection and Arcology (0.4): every value below is a draft for Ken to tune
export const DAILY_RARITY_ODDS = { rare: 0.15, landmark: 0.04, exotic: 0.004 }; // draft: Daily resident odds on the easiest day
export const DAILY_RARITY_HARD_FACTOR = 1.5; // draft: odds times this on the hardest day, smooth between
export const RARITY_EXTRAS = {
  common: { wants: 0, hates: 0, dream: false },
  rare: { wants: 1, hates: 0, dream: false },
  landmark: { wants: 1, hates: 1, dream: false },
  exotic: { wants: 2, hates: 1, dream: true },
}; // draft: traits a rarity adds to the base roll
export const DEMANDING_DREAM_FLOORS = [6, 7]; // draft: an Exotic dreams of a building this many floors tall
export const OFFER_BASE = { common: 0.1, rare: 0.07, landmark: 0.05, exotic: 0.03 }; // draft: offer chance by rarity
export const OFFER_HAPPY_BONUS = [0, 0, 0.02, 0.04, 0.07, 0.1]; // draft: added offer chance per happiness segment count, 0 to 5
export const OVER_PAR_MULTIPLIER = [[0, 0.25], [50, 0.5], [75, 0.75], [100, 1], [110, 1.25], [125, 1.5]]; // draft: [lowest percent of par, multiplier]
export const OFFER_PAR_FROM = 100; // draft: from this percent of par, offers and Deliveries multiply by par itself, no cap
export const DELIVERY_CHANCE = 0.2; // draft: Delivery chance before the multiplier
export const PERK_TYPES = ['rent', 'upkeep', 'morale']; // draft placeholders: perk kinds
export const PERK_MAGNITUDE = { common: [1, 1], rare: [1, 2], landmark: [2, 3], exotic: [3, 4] }; // draft placeholders: perk size range by rarity
export const TEMPERAMENTS = ['all-needs', 'perfectly-happy', 'no-hates', 'half-met']; // hidden departure rules for Rare, Landmark and Exotic
export const COMMON_TEMPERAMENT = 'threshold'; // Commons leave below a share of needs met
export const COMMON_DEPART_SHARE = 0.5; // draft: share of needs and wants a Common must have met, rounded down
export const COMMON_DEPART_MIN = 1; // fewest needs and wants a Common must have met
export const DELIVERY_RARITY_ODDS = { rare: 0.2, landmark: 0.06, exotic: 0.01 }; // draft: rarity of the module in a Delivery
// Reveal edge glow, stage by stage: grey, blue, marigold, red
export const REVEAL_GLOW = {
  width: [0.06, 0.09, 0.12, 0.16], // glow width, share of the screen's short side
  opacity: [0.35, 0.45, 0.55, 0.7], // glow strength per stage
  riseMs: 800, // grey glow fade in as the sketch starts
  chargeMs: 1000, // charge-up before each pop
  wobble: 0.02, // charge edge bubbling at its end, share of the short side
  bubbleHz: 0.8, // how fast the bubbling shape changes
  bubbleScale: 0.012, // bubble noise detail
  brighten: 0.4, // charge brightens by up to this share
  creep: 0.4, // charge creeps this share of the way to the next width
  shakeMs: 300, // screen shake over the end of the charge
  shakePx: 3, // strongest shake
  snapMs: 120, // pop snaps out in this long
  snapOver: 1.2, // pop peak, times the next stage's width
  settleMs: 450, // spring back to the next stage
  settleUnder: 0.96, // the spring's one small overshoot, times the next width
  shadowSpread: 0.3, // glow spread, share of its width
};
export const DELIVERY_FAMILIES = [
  'core', 'pilotis', 'transfer', 'strut', 'pier', 'buttress', 'housing', 'studio', 'hall', 'penthouse', 'shacks', 'flared', 'shop',
  'walkway', 'bridge', 'stair', 'ramp', 'deck', 'balcony', 'terrace', 'patio', 'garden', 'tank', 'plant', 'vent', 'skylight', 'antenna',
  'brise', 'fins', 'spout', 'panel', 'steps', 'planter', 'podium', 'smokestack', 'pipes', 'tankfarm', 'gantry', 'chimney', 'cooling',
  'solar', 'turbine', 'farm', 'greenhouse', 'market', 'planted', 'pumproom', 'smallpump', 'pumptank', 'watermain', 'powerroom', 'generator',
  'spring', 'raincatcher', 'well', 'disposal', 'arch', 'gym', 'clinic', 'school', 'shrine', 'bathhouse', 'foodstall', 'laundromat',
  'library', 'arcade', 'playground', 'teahouse', 'barber', 'pharmacy', 'workshop', 'courier', 'canteen', 'lookout', 'lamppost', 'floodlight',
]; // draft: families a Delivery may hold, equal odds; stream parts and supports left out
export const PIECE_QUIRKS = ['weathered', 'patched', 'stained']; // placeholders: piece quirks, none rolled yet
export const PIECE_QUIRK_CHANCE = 0; // draft: share of Delivery pieces with a quirk
export const OWNED_CAPS = { residents: 100, pieces: 200, deliveries: 30, former: 100 }; // draft: Collection caps; saved designs and visitors use SYNC_CAPS
export const OWNED_SOURCE_DAILY = 'daily'; // owned resident source for a Daily offer
export const REWARD_SEED_MAX = 4294967295; // reward seeds are 32 bit

// Arcology (0.4, Run F3): every value below is a draft for Ken to tune
export const ARCOLOGY_RENT = { common: 8, rare: 12, landmark: 18, exotic: 28 }; // draft: Bricks of capacity a deployed resident adds
export const ARCOLOGY_DREAM_RENT = { common: 2, rare: 3, landmark: 5, exotic: 7 }; // draft: extra Bricks of rent while a housed resident's dream is met (Arcology only)
export const RENT_FULL_PERCENT = 100; // rent percent at the starting score, and before a first filing
export const RENT_DROP_PER_POINT = 15; // rent percent lost per point below the starting score
export const RENT_FLOOR_PERCENT = 50; // least rent percent, however low the score
export const RENT_BONUS_PERCENT = [110, 118, 125]; // rent percent at 1, 2 and 3 points over the start; the last is the ceiling
export const RENT_LEAST = 1; // least rent a housed resident who pays rent pays
export const ARCOLOGY_RENT_PERK_STEP = 0; // draft: rent share moved per rent perk size; 0 until perks are tuned
export const ARCOLOGY_RENT_PERK_LIMIT = 0.25; // most a perk moves rent, either way
export const ARCOLOGY_BRICKS_PER_CELL = 1; // draft: Bricks a basic piece uses per cell of volume
export const ARCOLOGY_UTILITY_FAMILIES = ['generator', 'smallpump', 'powerroom', 'tank']; // basic utilities: power source, pump, relay, tank
export const ARCOLOGY_UTILITY_PER_CELL = 2; // draft: Bricks a basic utility uses per cell of volume
export const ARCOLOGY_SHELTER_PER_SLOT = 3; // draft: extra Bricks per resident a housing piece holds
export const ARCOLOGY_OWNED_PRICE = {
  common: { perCell: 2, base: 0 },
  rare: { perCell: 3, base: 0 },
  landmark: { perCell: 4, base: 8 },
  exotic: { perCell: 5, base: 20 },
}; // draft: owned piece Bricks by rarity, per cell of volume plus a base
export const ARCOLOGY_BASE_BRICKS = 20; // draft: base allowance, the same for everyone
export const ARCOLOGY_STARTER_SPARE = 2; // fewest Bricks the starter leaves spare
export const ARCOLOGY_STARTER_LIMIT = ARCOLOGY_BASE_BRICKS - ARCOLOGY_STARTER_SPARE; // most Bricks the starter may use
export const LOOK_ERA = 4; // look lists as they stand now; raise when one grows (2: made-over Home and Studio; 3: PVC table hydroponics; 4: water main and pump on the surface)
export const SURFACE_ERA = 4; // first look era whose basic pump stands on the surface, no slab (Run M10); older pumps keep it so lines drawn on it stay; the water main has no slab at any era (Run M10A)
export const LOOK_SPAN = 2 ** 32; // a stored look is era * span + its seed
export const HOME_LOOK_FAMILIES = ['housing', 'studio']; // basic pieces with made-over looks (Run M7); a design of one may carry that shape (mo)
export const PORT_ERA = 1; // source port layout new pieces get; 0 is before Run T9
export const ARCOLOGY_BASIC = [
  { id: 'home', family: 'housing', fp: '1x1', h: 1, seed: 4101, ports: 3 },
  { id: 'studio', family: 'studio', fp: '1x1', h: 1, seed: 4102, ports: 3 },
  { id: 'farm', family: 'farm', fp: '1x1', h: 1, seed: 4103, plot: 'planter' },
  { id: 'plot', family: 'farm', fp: '1x1', h: 1, seed: 4114, plot: 'farmplot' },
  { id: 'hydro', family: 'farm', fp: '1x1', h: 1, seed: 4115, plot: 'hydro' },
  { id: 'hydrofull', family: 'farm', fp: '1x1', h: 1, seed: 4116, plot: 'hydrofull' },
  { id: 'block', family: 'core', fp: '1x1', h: 1, seed: 4104, tab: 'decor' },
  { id: 'slab', family: 'deck', fp: '1x1', h: 1, seed: 4105, tab: 'decor' },
  { id: 'stair', family: 'stair', fp: '1x1', h: 2, seed: 4106, tab: 'decor' },
  { id: 'pump', family: 'smallpump', fp: '1x1', h: 1, seed: 4107 },
  { id: 'relay', family: 'powerroom', fp: '1x1', h: 1, seed: 4108 },
  { id: 'power', family: 'generator', fp: '1x1', h: 1, seed: 4109 },
  { id: 'water', family: 'tank', fp: '1x1', h: 1, seed: 4110 },
  { id: 'scrapsolar', family: 'solar', fp: '1x1', h: 1, seed: 4112, scrappy: true },
  { id: 'scrapwater', family: 'raincatcher', fp: '1x1', h: 1, seed: 4113, scrappy: true },
  { id: 'solararray', family: 'solar', fp: '1x1', h: 1, seed: 4133, mid: true },
  { id: 'cistern', family: 'raincatcher', fp: '1x1', h: 1, seed: 4134, mid: true },
  { id: 'scraplamp', family: 'lamppost', fp: '1x1', h: 1, seed: 4139 },
  { id: 'bridge1', family: 'walkway', fp: '1x3', h: 1, seed: 4120, tab: 'decor' },
  { id: 'bridge2', family: 'walkway', fp: '1x4', h: 1, seed: 4121, tab: 'decor' },
  { id: 'bridge3', family: 'walkway', fp: '1x5', h: 1, seed: 4122, tab: 'decor', later: true },
  { id: 'arch1', family: 'archway', fp: '1x1', h: 1, seed: 4136, tab: 'decor' },
  { id: 'arch2', family: 'archway', fp: '1x2', h: 1, seed: 4137, tab: 'decor' },
  { id: 'arch3', family: 'archway', fp: '1x3', h: 1, seed: 4138, tab: 'decor', later: true },
  { id: 'steps', family: 'steps', fp: '1x1', h: 1, seed: 4123, tab: 'decor' },
  { id: 'fins', family: 'fins', fp: '1x1', h: 1, seed: 4124, tab: 'decor' },
  { id: 'curve', family: 'buttress', fp: '1x1', h: 2, seed: 4125, tab: 'decor' },
  { id: 'brise', family: 'brise', fp: '1x1', h: 1, seed: 4126, tab: 'decor' },
  { id: 'panel', family: 'panel', fp: '1x1', h: 1, seed: 4127, tab: 'decor' },
  { id: 'pilotis', family: 'pilotis', fp: '1x1', h: 1, seed: 4128, tab: 'decor' },
  { id: 'pergola', family: 'deck', fp: '1x1', h: 1, seed: 4130, tab: 'decor', garden: 'pergola', unlock: 10 },
  { id: 'trellis', family: 'fins', fp: '1x1', h: 1, seed: 4131, tab: 'decor', garden: 'trellis', unlock: 20 },
  { id: 'gardenstairs', family: 'steps', fp: '1x1', h: 1, seed: 4132, tab: 'decor', garden: 'stairs', unlock: 30 },
]; // draft: always available pieces, no extra ports; ports: sides that take facade ports, as a mask; scrappy: makeshift tier 1 source; mid: tier 2 source; tab: Decor tab pieces; garden and unlock: Field Journal pieces and the discoveries they wait for; later: locked until a later update
export const ARCOLOGY_TRAY_ORDER = [
  'studio', 'home', 'farm', 'plot', 'hydro', 'hydrofull', 'scrapsolar', 'scrapwater', 'solararray', 'cistern', 'pump', 'relay', 'power', 'water', 'scraplamp',
  'block', 'stair', 'slab', 'bridge1', 'bridge2', 'bridge3', 'arch1', 'arch2', 'arch3', 'steps', 'fins', 'curve', 'brise', 'panel', 'pilotis',
  'pergola', 'trellis', 'gardenstairs',
]; // Basic then Decor tab order by piece id (Ken): Studio before Home (Run M5), plots small to large, then supply small to large; Field Journal pieces last (Run G1)
export const ARCOLOGY_DECOR_BRICKS = 1; // draft: Bricks of any Decor piece

// Farming plots (Run G1): every value is a draft; slots: per footprint cell, across and along
export const PLOT_TYPES = {
  planter: { slots: 2, rule: 'cap', roof: true, wet: false, bricks: 2, water: 0.5, power: 0, joins: true },
  farmplot: { slots: 3, rule: 'ground', roof: false, wet: false, bricks: 3, water: 1, power: 0, joins: true },
  hydro: { slots: 2, rule: 'cap', roof: true, wet: true, bricks: 3, water: 0.5, power: 0.5, unlock: 5 },
  hydrofull: { slots: 3, rule: 'cap', roof: true, wet: true, bricks: 6, water: 1, power: 1, unlock: 15, joins: true, kind: 'hydro' },
}; // draft: plot types (hydro is the Scrappy hydroponic); unlock: discoveries before the piece may be placed; joins: touching plots of the type draw as one bed; kind: the plot type recipes read it as
export const PLOT_FITTING = {
  planter: { z: 3.9 },
  farmplot: { z: 1.5 },
  hydro: { z: 2.7 },
  hydrofull: { z: 5.0 },
}; // draft: plot ports sit flush on the bed's side wall at this centre height, mm (no fitting or backing); hydroponic ports sit on pipe and wire end fittings (Run M9B)
export const PLOT_FITTING_HALF = [1.7, 1.6]; // frame stays straight this half width round a port spot, and its half height, mm
export const PLOT_PORT_MAX = 4; // most ports of one kind a bed shows
export const PLOT_PORT_ALONG = { 'water-in': 0.28, power: 0.5, 'water-out': 0.72 }; // where each port type sits along a plot side, share
export const PLOT_PORT_KINDS = { planter: ['water-in', 'water-out'], farmplot: ['water-in', 'water-out'], hydro: ['water-in', 'power'], hydrofull: ['water-in', 'water-out', 'power'] }; // port types on every side of a plot
export const PLOT_PORT_SPOTS = {
  hydro: [['water-in', 2, 0.5], ['power', 3, 0.5], ['water-in', 0, 0.5], ['power', 1, 0.5]],
  planter: [['water-in', 2, 0.332], ['water-out', 3, 0.444], ['water-in', 0, 0.3], ['water-in', 1, 0.36], ['water-in', 3, 0.66], ['water-out', 0, 0.52], ['water-out', 1, 0.58], ['water-out', 2, 0.56]],
}; // ports placed by hand: type, side, share along; the planter's first two stay where its lines were drawn before Run G1G
export const BRIDGE_BED_STYLES = 3; // bridge planter looks: plain planks, corner posts, a capped inner wall
export const BRIDGE_WALK_HALF_MM = 2.3; // inlet rule only: a bridge planter's inlet sits at least this plus a fitting half off the middle
export const BRIDGE_BED_SHARE = [0.35, 0.4]; // draft: each bridge bed's width, share of the arch, seeded per run
export const BRIDGE_BED_RAIL_MM = 1.7; // bridge railing inner face from the cell edge (arch inset 0.1 plus rail 1.6)
export const BRIDGE_RIM_MM = [5.2, 5.6]; // draft: bridge bed rim tops over the deck, lowest and highest, under the 6 mm railing top
export const BRIDGE_RIM_STEPS = 4; // seeded rim heights a bridge bed picks from
export const BRIDGE_BED_WALL_MM = [0.8, 0.1, 0.2]; // bridge bed inner wall thickness, most bow, walkway patch thickness
export const BRIDGE_SPLIT = [0.5, 1.4]; // draft: chance a side of a joined row is two beds, gap between them in mm
export const SLOT_RING_REACH = 0.425; // a slot's drawn ring radius, share of the slot pitch
export const BRIDGE_RUN_MAX = 3; // most planters in a row that keep the bridge beds
export const PLOT_OWNED_SLOTS = { ground: 3, raised: 2 }; // owned farm slots per cell, across, on the plinth or raised
export const PLOT_MAX_SLOTS = 54; // most slots one plot stores: a 2x3 owned farm at 3x3 a cell
export const PLOT_LOOK = {
  planter: { half: [7.2, 8.0], wall: [1.1, 1.6], top: [5.6, 7.4], soil: [3.8, 5.0] },
  farmplot: { half: [10.4, 11.6], wall: [0.9, 1.3], top: [2.8, 3.8], soil: [1.9, 2.7] },
  hydro: { half: [7.4, 8.4], wall: [0.6, 0.9], top: [6.5, 7.3], soil: [4.6, 5.4] },
  hydrofull: { half: [9.4, 9.9], wall: [0.5, 0.7], top: [5.6, 6.2], soil: [4.8, 5.2] },
}; // draft, render only: bed half width, wall, rim top and soil top ranges in mm
export const PLOT_BOARD_TURN_DEG = 2.5; // most a planter board turns off square
export const PLOT_WEAR_MAX = 3; // most worn notches on a rim
export const PLOT_TONES = ['wood', 'woodPale', 'woodDark', 'woodGrey']; // wood tones a plot rim picks from
export const PLOT_BED = {
  planter: { wall: 1.0, keep: 0.08, top: 6.4, board: [4.5, 8.5], turn: 1.8, bulge: 1.0, jitter: 0.15, joint: 0.2, stone: 0, stoneEdge: 0, cut: 0.5, inside: [3.5, 6.5], spill: 0.18, lumps: 2, tuft: 0.25, plank: 0.15, brick: 0.15 },
  farmplot: { wall: 1.0, keep: 0.15, top: 3.2, board: [5, 10], turn: 2.2, bulge: 0.45, jitter: 0.12, joint: 0.25, stone: 0.15, stoneEdge: 0.4, cut: 0.5, inside: [1.6, 2.1], spill: 0.22, lumps: 5, tuft: 0.35, plank: 0, brick: 0 },
  hydrofull: { wall: 0.6, keep: 0.1, top: 6.5, cut: 0.5, inside: [2.5, 4.5] },
}; // draft, render only: wall, gap kept off the slots, rim top, board length range, most board turn (deg), bulge and jitter (mm), chances of a joint gap, a stone, stone edging and a chamfered (not rounded) outside corner; inside corner diagonal length range (mm); chances of a spill, a tuft, a loose plank and a brick per side; lumps per cell
export const PLOT_CORNER_SHARE = [0.15, 0.35]; // draft: outside corner chamfer or rounding, diagonal edge as a share of a cell, held off each slot's round area
export const PLOT_SOIL_GAP_MM = 0.3; // a bed's one soil top sits this far under its lowest slot
export const PLOT_MOUND_GAP_MM = 0.12; // a slot's soil mound stops this far under the slot
// Human scale: the Core's door height, which the amenities match; person-sized props are shares of it
export const HUMAN_MM = 11.5; // door height, mm
export const HUMAN_SHARES = { door: 1, doorWide: 0.52, barrel: 0.5, crate: 0.33, benchSeat: 0.25, tableTop: 0.4, chairSeat: 0.25, counter: 0.45, awning: 0.95, bin: 0.4, sacks: 0.2, planter: 0.25 }; // height shares of HUMAN_MM; doorWide is the door width
export const PLOT_HUMAN_SHARES = { crate: 0.33, bucket: 0.25, can: 0.25, bag: 0.2, pot: 0.22, pile: 0.12, trowel: 0.2, fork: 0.2 }; // farming props by height share (tools by length); the rest keep their own size
export const PLOT_HUMAN_SPREAD = [0.92, 1.08]; // seeded size spread round a human-scale prop

export const PLOT_CLUTTER = {
  chance: 0.5, // a prop by an edge cell of a bed
  scale: [1.5, 1.9], // seeded prop size, before shrinking to fit
  light: 0.5, // share of props the light preset draws
  keepMm: 1.2, // clear gap between a prop and a port fitting along the side
  cornerMm: 3.5, // clear distance from a cell corner
  kinds: { pile: 1, bag: 1, can: 1, trowel: 0.7, fork: 0.7, bucket: 1, crate: 0.8, pot: 1, tuft: 1.4, stone: 1.2, leaves: 1, mushroom: 0.6 }, // how often each prop shows
}; // draft, render only: odds and ends round the outside of a bed

// Crops (Run G1): every value is a draft; names and hints are in ui/copy.js
// Row: id, tier, grow minutes, form, leaf colour, accent colour, grown height mm, recipe, grows ('water', 'both', or soil when left out)
// Recipe: near (exact grown neighbours by crop), and optional light, height and plot conditions
export const CROP_STARTERS = ['wheat', 'bean', 'mint', 'duckweed', 'waterspinach']; // a grain, a bean, an herb and two water plants every player knows (water ones: Run M8)
export const CROP_ROWS = [
  ['wheat', 0, 5, 'grass', 0x8fa04a, 0xd9b45a, 6.5, null],
  ['bean', 0, 6, 'vine', 0x4f8a3c, 0x7d5a3a, 6, null],
  ['mint', 0, 5, 'leafy', 0x5aa363, 0x9fd18f, 3.6, null, 'both'],
  ['duckweed', 0, 5, 'pad', 0x7cb84a, 0xb9de7a, 1.6, null, 'water'],
  ['waterspinach', 0, 6, 'leafy', 0x4f9a48, 0xe6e0f0, 3.8, null, 'water'],
  ['barley', 1, 6, 'grass', 0x9aa452, 0xe0c470, 6, { near: { wheat: 2 } }],
  ['pea', 1, 7, 'vine', 0x63a046, 0xb8d77a, 5.5, { near: { bean: 2 } }],
  ['basil', 1, 6, 'leafy', 0x3f8f45, 0x6cbf5f, 4, { near: { mint: 2 } }, 'both'],
  ['oat', 1, 8, 'grass', 0xa3a866, 0xe8dca0, 6.5, { near: { wheat: 1, mint: 1 } }],
  ['lentil', 1, 8, 'bush', 0x6f9447, 0xb08850, 3.8, { near: { bean: 1, wheat: 1 } }],
  ['chive', 1, 7, 'reed', 0x4d9a52, 0xc7a0d8, 4.5, { near: { mint: 1, bean: 1 } }, 'both'],
  ['rye', 1, 9, 'grass', 0x86924a, 0xb09a5a, 7.5, { near: { wheat: 3 } }],
  ['clover', 1, 10, 'flower', 0x4f9a4a, 0xe8e2ef, 2.8, { near: { mint: 3 } }],
  ['watermint', 1, 9, 'leafy', 0x4a9a6a, 0xa8d8c0, 3.4, { near: { mint: 3 }, plot: 'hydro' }, 'water'],
  ['azolla', 1, 8, 'pad', 0x6a9a50, 0xb85a4a, 1.4, { near: { duckweed: 2 }, plot: 'hydro' }, 'water'],
  ['corn', 2, 14, 'stalk', 0x5d9a3f, 0xf0c64a, 10, { near: { wheat: 2, bean: 1 } }],
  ['squash', 2, 16, 'vine', 0x4b8a3a, 0xe58a2a, 4.5, { near: { pea: 2, bean: 1 } }],
  ['tomato', 2, 15, 'bush', 0x4a8b3b, 0xd8452f, 6.5, { near: { basil: 2, pea: 1 } }, 'both'],
  ['lettuce', 2, 11, 'leafy', 0x8cc36a, 0xc7e39a, 3.4, { near: { mint: 2, chive: 1 } }, 'both'],
  ['carrot', 2, 13, 'root', 0x5f9f45, 0xe8812e, 4, { near: { oat: 1, lentil: 1 } }],
  ['sunflower', 2, 18, 'flower', 0x5b8f3c, 0xf2c230, 11, { near: { barley: 1, clover: 1 } }],
  ['rice', 2, 17, 'grass', 0x7fb35a, 0xe9e3c4, 5.5, { near: { rye: 2, mint: 1 }, plot: 'farmplot' }, 'both'],
  ['onion', 2, 12, 'root', 0x6aa358, 0xc58bb0, 4.2, { near: { chive: 2 } }],
  ['strawberry', 2, 14, 'bush', 0x3f8a40, 0xe23a4a, 3, { near: { clover: 2, bean: 1 } }, 'both'],
  ['potato', 2, 19, 'bush', 0x5e8c43, 0xf1ede0, 4.6, { near: { lentil: 2, oat: 1 } }],
  ['pakchoi', 2, 12, 'leafy', 0x5aa050, 0xe8f0d8, 3.8, { near: { mint: 2, chive: 1 }, plot: 'hydro' }, 'both'],
  ['arrowhead', 2, 15, 'reed', 0x4f8f4a, 0xf4f0f8, 5, { near: { waterspinach: 2, azolla: 1 }, plot: 'hydro' }, 'water'],
  ['waterchestnut', 2, 16, 'reed', 0x5a9a48, 0x5a3a2a, 4.8, { near: { azolla: 2, duckweed: 1 }, plot: 'hydro' }, 'water'],
  ['watercelery', 2, 13, 'leafy', 0x6aaa5a, 0xd8ecb0, 4.2, { near: { watermint: 1, waterspinach: 1 }, plot: 'hydro' }, 'water'],
  ['pepper', 3, 26, 'bush', 0x3f7f3a, 0xd23a2a, 6, { near: { tomato: 1, basil: 1 }, light: 'open' }, 'both'],
  ['sage', 3, 24, 'leafy', 0x8aa38a, 0xb6c7b0, 4.2, { near: { mint: 1, basil: 1, chive: 1 }, height: 'low' }],
  ['ginger', 3, 32, 'reed', 0x5c9a4f, 0xe0b45a, 6.5, { near: { carrot: 1, onion: 1 }, light: 'partial' }],
  ['mushroom', 3, 28, 'caps', 0xd8cbb4, 0x9a6a4a, 3.2, { near: { oat: 2 }, light: 'shade' }],
  ['kale', 3, 22, 'leafy', 0x3d6f4f, 0x6a5a8a, 5, { near: { lettuce: 2, chive: 1 } }, 'both'],
  ['eggplant', 3, 36, 'bush', 0x4a7f3f, 0x5a2e6a, 6.5, { near: { tomato: 2, squash: 1 } }],
  ['melon', 3, 40, 'vine', 0x4f8f3a, 0xa8c85a, 4.2, { near: { squash: 2, strawberry: 1 }, light: 'open' }],
  ['lavender', 3, 30, 'flower', 0x7f9a7a, 0x9a7ad0, 5.5, { near: { clover: 2, basil: 1 }, height: 'low' }],
  ['watercress', 3, 25, 'leafy', 0x5fae5a, 0xd8eccf, 3, { near: { lettuce: 1, mint: 1 }, plot: 'hydro' }, 'water'],
  ['sorghum', 3, 44, 'stalk', 0x6c9440, 0xa3442a, 11, { near: { corn: 2, rye: 1 } }],
  ['tea', 3, 34, 'bush', 0x2f6a3a, 0xf0ead8, 5, { near: { basil: 1, chive: 2 }, light: 'partial', height: 'low' }],
  ['mizuna', 3, 23, 'leafy', 0x4a8f40, 0x9ac86a, 4, { near: { lettuce: 2, chive: 1 }, plot: 'hydro' }, 'both'],
  ['lemongrass', 3, 30, 'reed', 0x8ab05a, 0xd8e4a0, 7, { near: { chive: 1, basil: 1, waterspinach: 1 }, plot: 'hydro' }, 'both'],
  ['taro', 3, 33, 'leafy', 0x3f7f48, 0x7a4a6a, 6, { near: { arrowhead: 1, waterchestnut: 1 }, light: 'partial', plot: 'hydro' }, 'water'],
  ['cattail', 3, 35, 'reed', 0x6a8a48, 0x7a4f2a, 9, { near: { arrowhead: 2, rice: 1 }, plot: 'hydro' }, 'water'],
  ['saffron', 4, 75, 'flower', 0x6d8f5a, 0xb35ad8, 4.5, { near: { lavender: 2, sunflower: 1 }, height: 'high' }],
  ['wasabi', 4, 100, 'leafy', 0x4c8f5c, 0x9fd8a0, 4, { near: { watercress: 2, ginger: 1 }, light: 'shade', plot: 'hydro' }, 'water'],
  ['truffle', 4, 110, 'caps', 0x6a5444, 0x2e2420, 2.4, { near: { mushroom: 3, oat: 1 }, light: 'shade', plot: 'farmplot' }],
  ['vanilla', 4, 90, 'vine', 0x4f8a45, 0xf3ecc2, 7, { near: { pepper: 1, tea: 1, melon: 1 }, light: 'partial' }],
  ['cacao', 4, 120, 'tree', 0x3f6f3a, 0xa0522d, 11, { near: { eggplant: 1, kale: 1, sorghum: 1 } }],
  ['lotus', 4, 85, 'pad', 0x4f9a5a, 0xf2a6c0, 3.2, { near: { rice: 2, watercress: 1 }, plot: 'hydro' }, 'water'],
  ['apple', 4, 105, 'tree', 0x4d8a3c, 0xd83a30, 12, { near: { strawberry: 2, melon: 1, sunflower: 1 }, height: 'high' }],
  ['wildrice', 4, 95, 'grass', 0x7a9a4a, 0x6a3a2a, 7, { near: { cattail: 2, rice: 1 }, light: 'open', plot: 'hydro' }, 'water'],
  ['waterlily', 4, 90, 'pad', 0x4a8a58, 0xf6f2ea, 2.8, { near: { taro: 1, waterchestnut: 2 }, light: 'shade', plot: 'hydro' }, 'water'],
  ['moonflower', 5, 180, 'flower', 0x4f7f6a, 0xeef2ff, 6, { near: { saffron: 1, lotus: 1 }, light: 'shade', height: 'high' }],
  ['goldrice', 5, 150, 'grass', 0x9ab55a, 0xf0c040, 6, { near: { rice: 6, wheat: 2 }, light: 'open', plot: 'farmplot' }],
  ['dragonfruit', 5, 200, 'caps', 0x5a9a5a, 0xe0407a, 7.5, { near: { cacao: 1, vanilla: 1, pepper: 1 }, light: 'open', height: 'high' }],
  ['starfruit', 5, 240, 'tree', 0x4a8a40, 0xf0d040, 12.5, { near: { apple: 2, cacao: 1, vanilla: 1 }, light: 'partial' }],
  ['giantlily', 5, 210, 'pad', 0x5a8a3f, 0xd83a5a, 3.4, { near: { waterlily: 2, lotus: 1 }, light: 'open', plot: 'hydro' }, 'water'],
]; // draft crop tree: 58 crops, 5 of them starters; water crops and crosses from Run M8
export const CROP_CHANCE = { 4: 0.5, 5: 0.5 }; // draft: chance a tier 4 or 5 try succeeds; other tiers are certain
export const CROP_PITY_TRIES = 3; // the try that always succeeds
export const CROP_STAGES = [0.34, 1]; // growth shares where seedling turns middle, and middle turns grown
export const PLANT_SWAY_MM = 0.35; // grown plant sway at the tip
export const PLANT_LIGHT_SHARE = 0.5; // share of plants the light preset draws
export const LIGHT_ENCLOSED_SIDES = 3; // filled side cells at a plot's level that make it enclosed
export const GARDEN_TICK_MS = 4000; // growth check while the Arcology is open
export const GARDEN_FOCUS = {
  restDim: 0.55, // how much darker pieces that are not plots get (45% left)
  restGrey: 0.5, // how much colour pieces that are not plots lose
  plotDim: 0.45, // how much darker the other plots get
  lift: 0.05, // how much brighter the focused plot gets
  poolSoftMm: 12, // plinth light pool: lit to the bed's reach, gone this far past
  fadeMs: 450, // fade in and out, matched to the camera glide
}; // draft: Garden mode spotlight
export const GARDEN_BOOK = {
  turnMs: 300, // journal page turn, out and in
  widthPx: 300, // book width before it is laid out
  bookmarkPx: 70, // bookmark width
  bookmarkSwapMs: 150, // old bookmark slides down, then the new pops up
  sketchMs: 1500, // a new plant's sketch drawing itself
  revealHoldMs: 2000, // the new plant's page stays this long after drawing
  slideMs: 250, // drawers sliding off and on
}; // draft: Garden mode drawers and Field Journal book
export const TUTOR_FOCUS = {
  keep: 0.35, // share of each faded piece still drawn
  grey: 0.85, // how much colour faded pieces lose
  padMm: 1.2, // focus box grows this much so the target's edges stay sharp
  boxes: 6, // most pieces kept in full colour at once: target, moved piece, spot and what is under
  ghostMix: 0.7, // yellow on the Your turn ghost
  ghostPulse: 0.25, // how far its yellow swings each pulse
  pulseS: 1.2, // seconds per pulse, as the outlines
}; // tutorial 3D focus: the target stays, the rest fades
export const TUTOR_READ = {
  baseMs: 1000, // a read-only step's time before its text
  msPerChar: 55, // reading time per character of box text
  minMs: 1500, // shortest a read-only step stays up
  maxMs: 6500, // longest a read-only step stays up
}; // draft: tutorial reading time, longer text longer
export const ARCOLOGY_BASIC_COUNT = 999; // basic pieces on offer; Bricks are the real limit
export const ARCOLOGY_STARTER_FILLERS = [1, 3]; // draft: plain filler pieces in the starter, fewest and most
export const ARCOLOGY_STARTER_STAIR = 0.5; // draft: chance the starter tries one stair
export const ARCOLOGY_STARTER_TRIES = 40; // starter layouts tried before the plain fallback
export const ARCOLOGY_STARTER_MIX_SHARE = 0.25; // share of the tries that keep the seed's piece mix
export const ARCOLOGY_HALF_SHARE = 0.5; // share of needs the half-met temperament asks for
export const ARCOLOGY_PLAN_BYTES = 49152; // largest plan stored, JSON characters
export const ARCOLOGY_PLAN_PIECES = 400; // most pieces in one plan

// Arcology base stats (0.4, Run F4a): the Daily keeps its own; perks raise these
export const ARCOLOGY_WIRE_BUDGET = 5; // draft: drawn wire reach from a source or relay, cells (Daily 8)
export const ARCOLOGY_PUMP_HEAD = { smallpump: 6 }; // draft: pump head by family in the Arcology (Daily 9)
export const HOME_DEMAND_FLOOR = 0.25; // least water or power a home needs after cuts

// Arcology supply (0.4, Run F4D): every value is a draft; units are resident slots, the Daily and Infinite keep their own
export const ARCOLOGY_SLOT_DEMAND = { water: 1, power: 1 }; // draft: water and power a home needs per resident slot
export const ARCOLOGY_WATER_SUPPLY = { tank: 3, rain: 3, spring: 3, roof: 0, pumptank: 3, pumproom: 4, well: 3 }; // draft: units per water source row
export const ARCOLOGY_POWER_SUPPLY = { generator: 3, turbine: 3, solar: 3, wheel: 3 }; // draft: units per power source family
export const ARCOLOGY_CORE = { family: 'core', fp: '1x1', h: 1, seed: 4111, id: 1, cell: [0, 0], rot: 0, ports: 1 }; // the fixed Core piece, its home cell and port side (1: side 0, east, toward the starting scene)
export const ARCOLOGY_PLINTH_CELLS = 14.57; // draft: Arcology plinth width in cells, one ring past 12, its corners fully on
export const ARCOLOGY_SCENE_CELLS = [[6, -3], [6, 2]]; // corner cells of the block under the starting scene, kept clear
export const ARCOLOGY_CORE_PORT_CAPACITY = 4; // lines the Core's one water and one power port each take
export const ARCOLOGY_PLAN_PORTS = 3; // plan port version: 2 since basic homes and the Core got fewer ports (Run F4E), 3 since the Core's ports sit side by side (Run F4F)
export const ARCOLOGY_FIRST_PORTS = 2; // oldest port version a plan keeps when cleaned
export const ARCOLOGY_CORE_SUPPLY = { water: 4, power: 4, head: 6 }; // draft: Core water and power units, pump head of its water
export const ARCOLOGY_SOURCE_BRICKS = { water: 14, power: 14 }; // draft: Bricks of the water main and generator, late pieces
export const ARCOLOGY_SCRAPPY_SUPPLY = 1; // draft: units a scrappy solar panel or water catcher supplies
export const ARCOLOGY_SCRAPPY_BRICKS = 3; // draft: Bricks of a scrappy source
export const SCRAP_LAMP = { bricks: 2, power: 0.5, radius: 1.25 }; // draft: Scrappy lamp Bricks, power it draws, light reach in cells from the bulb (the 4 modules beside it, no diagonals)
export const ARCOLOGY_MID_SUPPLY = 3; // draft: units a solar array or rain cistern supplies
export const ARCOLOGY_HEIGHT_PER_FLOOR = 0.1; // draft: Arcology solar and wind output gained per floor above the plinth, share of its own
export const ARCOLOGY_HEIGHT_MAX = 0.5; // draft: most an Arcology solar or wind source gains from height, share of its own
export const ARCOLOGY_HEIGHT_ROUND = 0.25; // raised Arcology output rounded down to this, units
export const ARCOLOGY_MID_BRICKS = 7; // draft: Bricks of a mid tier source
export const ARCOLOGY_HIGH_SUPPLY = 8; // draft: units the generator room or water main supplies
export const ARCOLOGY_MAIN_LIFT = 2; // draft: floors the water main's built-in pump lifts its water, head is spent only across
export const JOINED_MAIN_BENDS = 2; // draft: pipe bends a pump joined to the main adds to the main's
export const ARCOLOGY_SOURCE_LINES = {
  scrappy: { head: 3, pipeBends: 6, wire: 5, wireBends: 4 },
  mid: { head: 4, pipeBends: 7, wire: 7, wireBends: 6 },
  high: { head: 5, pipeBends: 8, wire: 9, wireBends: 8 },
}; // draft: Arcology source line limits by tier: pipe head and bends, wire cells and bends
export const ARCOLOGY_CORE_SEARCH = 6; // rings searched for a free Core cell in an older Arcology
export const ARCOLOGY_CORE_TRIES = 8; // free cells an older Arcology's Core is tried on before the best is kept

// Perks (0.4, Run F4a): every value below is a draft for Ken to tune; names and lines are in ui/copy.js
export const PERK_TIERS = ['general', 'rare', 'landmark', 'exotic']; // perk tiers, lowest first
export const PERK_KINDS = ['utility', 'economy', 'social', 'luck', 'trade-off', 'unique']; // perk kinds, panel order
export const PERK_SCALE = { common: 1, rare: 1.5, landmark: 2, exotic: 3 }; // draft: general perk values times this by resident rarity
export const PERK_DRAW = {
  common: [['general', 1]],
  rare: [['rare', 0.6], ['general', 0.4]],
  landmark: [['landmark', 0.5], ['rare', 0.3], ['general', 0.2]],
  exotic: [['landmark', 0.5], ['rare', 0.3], ['general', 0.2]],
}; // draft: tier odds by resident rarity; an Exotic also always gets its unique perk
export const PERKS_PER_RESIDENT = 1; // perks drawn besides an Exotic's unique one
export const PERK_CHANCE = { common: 0.4, rare: 0.8, landmark: 1, exotic: 1 }; // chance a newly acquired resident gets a drawn perk, by rarity (Ken, Run F4C)
export const PERK_LUCK_REPEAT = 0.5; // each extra copy of the same luck perk counts this much
export const PERK_ROUND = 10; // boosted values rounded to a tenth
// Perk catalogue at Common strength: tier, kind, upside ranges [low, high, step], downsides, reach in cells
export const PERKS = {
  plumber: { tier: 'general', kind: 'utility', up: { head: [0.5, 1, 0.5] }, reach: 3 },
  electrician: { tier: 'general', kind: 'utility', up: { reach: [1, 1.5, 1] } },
  pipefitter: { tier: 'general', kind: 'utility', up: { bends: [1, 1.5, 1] } },
  lineworker: { tier: 'general', kind: 'utility', up: { bends: [1, 1.5, 1] } },
  frugal: { tier: 'general', kind: 'utility', up: { power: [0.5, 0.75, 0.25] } },
  watersaver: { tier: 'general', kind: 'utility', up: { water: [0.5, 0.75, 0.25] } },
  tinkerer: { tier: 'general', kind: 'utility', up: { lines: [1, 1.5, 1] } },
  steady: { tier: 'general', kind: 'economy', up: { rent: [4, 6, 1] } },
  mason: { tier: 'general', kind: 'economy', up: { bricks: [1, 1, 1] }, reach: 2 }, // bricks: capacity per step (Run M5)
  gardener: { tier: 'general', kind: 'economy', up: { bricks: [1, 1, 1] }, reach: 3 },
  scavenger: { tier: 'general', kind: 'economy', up: { bricks: [1, 1, 1] } },
  neighbour: { tier: 'general', kind: 'social', up: { happy: [0.5, 0.75, 0.25] }, reach: 2 },
  host: { tier: 'general', kind: 'social', up: { serves: [1, 1, 1] }, reach: 2 },
  storyteller: { tier: 'general', kind: 'social', up: { happy: [0.5, 0.75, 0.25] }, reach: 2 },
  lucky: { tier: 'general', kind: 'luck', up: { offer: [1, 1.5, 0.5] } },
  courier: { tier: 'general', kind: 'luck', up: { delivery: [1, 1.5, 0.5] } },
  appraiser: { tier: 'general', kind: 'luck', up: { odds: [10, 15, 1] } },
  nightshift: { tier: 'general', kind: 'trade-off', up: { rent: [8, 10, 1] }, down: { happy: -0.5 }, reach: 1 },
  recluse: { tier: 'general', kind: 'trade-off', up: { rent: [10, 12, 1] }, down: { hate: 1 }, reach: 2 },
  greenthumb: { tier: 'general', kind: 'trade-off', up: { farms: [2, 2, 1] }, down: { water: 1 }, reach: 3 },
  siphon: { tier: 'general', kind: 'trade-off', up: { farms: [2, 2, 1] }, down: { bricks: 1 }, reach: 3 },
  overclocker: { tier: 'general', kind: 'trade-off', up: { head: [1, 1.5, 0.5] }, down: { power: 1 } },
  earlyriser: { tier: 'general', kind: 'trade-off', up: { rent: [6, 8, 1] }, down: { want: 1 } },
  nightowl: { tier: 'general', kind: 'trade-off', up: { rent: [6, 8, 1] } },
  chatterbox: { tier: 'general', kind: 'trade-off', up: { happy: [0.75, 1, 0.25] }, down: { want: 2 }, reach: 2 },
  musician: { tier: 'general', kind: 'trade-off', up: { serves: [1, 1, 1] }, down: { hate: 1 }, reach: 2 },
  guardian: { tier: 'rare', kind: 'utility', up: { wards: [1, 1, 1] }, down: { power: 1, water: 1 } },
  dogowner: { tier: 'rare', kind: 'social', up: { serves: [1, 1, 1] }, reach: 2 },
  foreman: { tier: 'rare', kind: 'economy', up: { share: [5, 7, 1] } },
  engineer: { tier: 'rare', kind: 'utility', up: { head: [0.5, 1, 0.5] } },
  mediator: { tier: 'rare', kind: 'social', up: { ignore: [1, 1, 1] }, reach: 2 },
  landlord: { tier: 'rare', kind: 'economy', up: { perResident: [1, 2, 1] }, reach: 2 },
  hydrologist: { tier: 'rare', kind: 'utility', up: { climb: [1, 1, 1] } },
  retired: { tier: 'rare', kind: 'utility', up: { nolimit: [1, 1, 1] } },
  patron: { tier: 'landmark', kind: 'social', up: { amenity: [2, 3, 1] }, reach: 3 },
  benefactor: { tier: 'landmark', kind: 'economy', up: { rentAll: [2, 3, 1] } },
  superintendent: { tier: 'landmark', kind: 'social', up: { saves: [1, 1, 1] } },
  chiefengineer: { tier: 'landmark', kind: 'utility', up: { reach: [1, 2, 1] } },
  elder: { tier: 'landmark', kind: 'utility', up: { wards: [2, 2, 1] }, down: { power: 1, water: 1 } },
  celebrity: { tier: 'landmark', kind: 'luck', up: { offerAll: [3, 4, 0.5] }, down: { crowd: 4 }, reach: 2 },
  headliner: { tier: 'landmark', kind: 'luck', up: { offerAll: [3, 4, 0.5] } },
  mentor: { tier: 'exotic', kind: 'unique', up: { boost: [25, 30, 1] }, reach: 3 },
  collector: { tier: 'exotic', kind: 'unique', up: { odds: [50, 75, 5] }, down: { rentShare: 0.5 } },
  hermit: { tier: 'exotic', kind: 'unique', up: { rent: [60, 80, 5] } },
  alchemist: { tier: 'exotic', kind: 'unique', up: { supply: [1, 2, 0.5], farms: [2, 2, 1] }, down: { power: 1 }, reach: 3 },
  nightmayor: { tier: 'exotic', kind: 'unique', up: { happy: [0.5, 1, 0.25] }, down: { power: 1 }, reach: 4 },
  ratking: { tier: 'exotic', kind: 'unique', up: { bricks: [1, 1, 1] }, down: { rentShare: 0, happy: -1 }, reach: 1 },
  cartographer: { tier: 'exotic', kind: 'unique', up: { trade: [2, 2, 1] } },
};
export const PERK_CAPPED_STATS = ['offer', 'delivery', 'odds', 'offerAll']; // luck values; never boosted by Library or Mentor
export const MENTOR_LIMIT = 0.35; // most Mentor and Library add to a perk's upsides together
export const PERK_AMENITY_GROUPS = {
  social: ['teahouse', 'foodstall', 'canteen', 'market', 'hall'],
  leisure: ['gym', 'arcade', 'playground', 'lookout', 'teahouse'],
  park: ['playground'],
  lookout: ['lookout'],
}; // draft: amenity want types a perk or module function may stand in for
export const PERK_QUIET_WANTS = ['calm']; // wants that make a Musician a hate
export const DOG_TERRACE_FAMILIES = ['terrace']; // terraces a Dog Owner may use
export const STRUCTURE_FAMILIES = [
  'core', 'deck', 'stair', 'steps', 'ramp', 'walkway', 'bridge', 'arch', 'archway', 'pilotis', 'pier', 'strut', 'transfer', 'support',
  'buttress', 'podium', 'terrace', 'balcony', 'patio', 'fins', 'brise', 'panel',
]; // structural families: house, serve and supply nothing (Mason counts them)
export const STEADY_RENT_LEAST = 1; // draft: Steady adds at least this many Bricks of rent, times the rarity scale
export const BENEFACTOR_LEAST = 1; // draft: Bricks of rent each tenant gets from a Benefactor at least
export const BENEFACTOR_LIMIT = 2; // draft: most Bricks one Benefactor adds in total, times the rarity scale
export const MASON_PIECES = 4; // structural pieces near home per step of Mason capacity
export const MASON_STEPS = 2; // most steps of Mason capacity
export const FARM_FAMILIES = ['farm']; // farms for the Gardener and farm perks

// Farm want (0.4, Run F4b): drafts
export const FARM_WANT_WEIGHT = 0.75; // draft: roll weight of the farm want; other wants weigh 1
export const FARM_WANT_FOOD = 1; // farms a resident needs within reach; a Planted support is half
export const RESIDENT_LIKE_CHANCE = 0.35; // draft: share of owned residents who like a crop (Run G1)
export const RESIDENT_LIKE_TIERS = [1, 3]; // draft: crop tiers a like is drawn from
export const RESIDENT_LIKE_BOOST = 0.5; // draft: wants a met like counts as, Arcology only
export const RESIDENT_LIKE_CELLS = AMENITY_NEAR_CELLS; // a liked plant counts within the farm want's reach

// Named Exotics (0.4, Run F4b): drafts; one fixed character each, with its unique perk and dreams
export const EXOTICS = {
  mentor: { name: 'The Mentor', perk: 'mentor', dreams: ['mentorlibrary', 'mentorschool'] },
  collector: { name: 'The Collector', perk: 'collector', dreams: ['collectorrarities', 'collectorfamilies'] },
  hermit: { name: 'The Hermit Saint', perk: 'hermit', dreams: ['hermittower', 'hermitretreat'] },
  alchemist: { name: 'The Alchemist', perk: 'alchemist', dreams: ['alchemistsprings', 'alchemistbaths'] },
  nightmayor: { name: 'The Night Mayor', perk: 'nightmayor', dreams: ['mayorhomes', 'mayornightlife'] },
  ratking: { name: 'The Rat King', perk: 'ratking', dreams: ['ratundercroft', 'ratshanties'] },
  cartographer: { name: 'The Cartographer', perk: 'cartographer', dreams: ['cartovista', 'cartosummit'] },
}; // draft names; dream ids are in residents.js DREAMS
export const EXOTIC_DREAM_RULES = {
  mentorlibrary: { library: 3, residents: 3, residentCells: 3 },
  mentorschool: { school: 3, lookout: 4 },
  collectorrarities: { rarities: 3, cells: 4 },
  collectorfamilies: { families: 4, cells: 4 },
  hermittower: { floor: 6, shrine: 3 },
  hermitretreat: { farm: 2, alone: 3 },
  alchemistsprings: { sources: 2, cells: 3 },
  alchemistbaths: { bathhouse: 3, well: 3 },
  mayorhomes: { homes: 6, cells: 4 },
  mayornightlife: { cells: 3, families: ['arcade', 'foodstall'] },
  ratundercroft: { amenity: 3 },
  ratshanties: { shacks: 3, cells: 3 },
  cartovista: { lookout: 2, reach: 3 },
  cartosummit: { floor: 5 },
}; // draft: the numbers in each Exotic dream, cells are straight-line
export const DREAM_WATER_FAMILIES = ['tank', 'raincatcher', 'spring', 'well']; // water sources an Alchemist dream counts

// Special resident looks (0.4, Run F4b): drafts
export const EVENT_COLOURS = {}; // event id to its mark colour; no events yet
export const EVENT_MARK_COLOUR = 0xd8432a; // mark colour when an event has no colour of its own
export const RARITY_RING_OPACITY = 0.45; // Arcology ring at a hovered or selected resident's feet
export const RARITY_RING_MM = [2.6, 3.6]; // ring inner and outer radius, mm
export const PERK_SAVE_RARITIES = ['common', 'rare']; // residents the Superintendent may save
export const WARD_RARITY = 'common'; // only Commons may be wards

// Housing preference (0.4, Run F4a): drafts
export const PREFERENCE_CHANCE = 0.3; // draft: share of residents with a preferred housing type
export const PREFERENCE_TYPES = ['shacks', 'studios', 'penthouse']; // preferred housing types
export const PREFERENCE_FAMILIES = { shacks: ['shacks'], studios: ['studio'] }; // family per type; penthouse uses the penthouse check
export const PREFERENCE_HAPPY = 0.5; // draft: happiness boost when housed in the preferred type
export const PREFERENCE_BOOST = 0.1; // draft: added to perk upsides when housed in the preferred type

// Happiness as a number: boosts count as wants met, in wants
export const HAPPY_BOOST_MAX = 3; // largest boost a filing may claim
export const FAVOURITE_AMENITY_BOOST = 0.5; // draft: Arcology happiness when the named amenity itself meets a want

// Amenity functions (0.4, Run F4a): drafts; Commons only sometimes, rarer ones stronger
export const AMENITY_FUNCTION_CHANCE = 0.15; // draft: share of Common amenities with a weak function
export const AMENITY_STRENGTH = { weak: 0.5, rare: 1, landmark: 1.5, exotic: 2 }; // draft: function strength by rarity
export const AMENITY_FUNCTIONS = {
  library: { reach: 2, boost: 0.1 },
  clinic: { reach: 3, covers: 2 },
  school: { reach: 3, offer: 1 },
  shrine: { reach: 2, ignore: 1 },
  canteen: { reach: 3, farms: 1 },
  bathhouse: { reach: 2, happy: 0.5, water: 1 },
}; // draft: function values at strength 1; offer in percent

// Special modules (0.4, Run F4a): owned pieces from Deliveries, drafts
export const SPECIAL_MODULES = {
  highlift: { families: ['smallpump', 'pumproom'], head: { rare: 2, landmark: 3, exotic: 5 } },
  twinturbine: { families: ['turbine'], supply: { rare: 1, landmark: 1.5, exotic: 2 } },
  copperrelay: { families: ['powerroom'], reach: { rare: 2, landmark: 2, exotic: 2 } },
  plantedsupport: { families: ['pilotis', 'strut', 'pier', 'buttress'], quirk: true, farms: 0.5 },
  rainroof: { families: ['skylight', 'vent'], supply: { rare: 0.5, landmark: 0.5, exotic: 1 } },
  sunterrace: { families: ['terrace'] },
  leanshacks: { families: ['shacks'], cut: 0.25 },
  packedshacks: { families: ['shacks'], rooms: 1, more: 0.25 },
}; // draft: what each special adds by rarity
export const SPECIAL_CHANCE = { common: 0, rare: 0.5, landmark: 0.75, exotic: 1 }; // draft: chance a Delivery piece of a special family is special
export const PLANTED_QUIRK_CHANCE = 0.25; // draft: chance a Delivery support is planted

// Module functions and services (0.4, Run M1): every value is a draft; Arcology only, owned pieces
export const MODULE_FUNCTION_VERSION = 1; // catalogue version; a new one rerolls every function
export const MODULE_PLAIN_SHARE = 0.5; // draft: share of Common pieces that roll Plain
export const MODULE_PREMIUM_BRICKS = 2; // draft: Bricks a Premium function adds (Ken, Run F3)
export const AMENITY_PRICE_MIN = 1; // a Standard amenity costs at least this many Bricks
export const MODULE_FUNCTION_FAMILIES = {
  structural: ['pilotis', 'transfer', 'strut', 'pier', 'buttress', 'support', 'arch', 'archway', 'core', 'deck', 'stair', 'ramp', 'walkway', 'bridge', 'podium'],
  decor: ['brise', 'fins', 'spout', 'panel', 'steps', 'planter', 'balcony', 'terrace', 'patio', 'vent', 'skylight', 'antenna', 'plant', 'pipes', 'smokestack', 'chimney', 'cooling', 'tankfarm', 'gantry'],
}; // draft: families that roll structural or decor functions
export const MODULE_UTILITY_FAMILIES = ['pumproom', 'smallpump', 'pumptank', 'powerroom', 'turbine', 'solar', 'generator', 'well', 'raincatcher', 'lamppost', 'floodlight']; // useful pieces: rarity boosts their main stat
export const MODULE_UTILITY_BOOST = { common: 0, rare: 0.25, landmark: 0.5, exotic: 1 }; // draft: share added to a utility's main stat
export const MODULE_UTILITY_STEP = 0.25; // boosted outputs round to this
export const MODULE_FUNCTIONS = {
  service: { kind: 'amenity', cost: 'standard' },
  community: { kind: 'amenity', cost: 'free', capacity: -1 },
  flagship: { kind: 'amenity', cost: 'premium', capacity: 3 },
  bargain: { kind: 'amenity', cost: 'bargain', fromId: 14 },
  readingroom: { kind: 'amenity', families: ['library', 'school'], cost: 'standard', boost: { common: 0.1, rare: 0.1, landmark: 0.15, exotic: 0.2 } },
  shrineofcalm: { kind: 'amenity', families: ['shrine'], cost: 'standard', reach: 2, ignore: 1 },
  kitchengarden: { kind: 'amenity', families: ['canteen', 'foodstall', 'teahouse'], cost: 'standard', reach: 3 },
  bathsteam: { kind: 'amenity', families: ['bathhouse'], cost: 'standard', happy: { common: 0.25, rare: 0.25, landmark: 0.5, exotic: 0.75 }, water: 1 },
  nightmarket: { kind: 'amenity', categories: ['food', 'leisure'], cost: 'standard', perResident: 2, noise: 1 },
  pumpcore: { kind: 'structural', cost: 'premium', skip: 'no pump role for a non-pump family yet' },
  relaycore: { kind: 'structural', cost: 'standard' },
  prefab: { kind: 'structural', cost: 'standard', cut: 1 },
  lamp: { kind: 'structural', cost: 'standard', radius: { common: 1.5, rare: 1.5, landmark: 2, exotic: 2.5 } },
  greenwall: { kind: 'decor', cost: 'standard', skip: 'no garden want, only a garden dream' },
  billboard: { kind: 'decor', cost: 'standard', rent: { common: 3, rare: 3, landmark: 4, exotic: 5 }, reach: 3 },
  landmarkview: { kind: 'decor', cost: 'standard', reach: 3 },
  soupkitchen: { kind: 'signature', cost: 'standard', perFarm: 1, upTo: 3, cells: 3, scale: ['upTo'] },
  latenight: { kind: 'signature', cost: 'standard', lit: 2, noise: 1, scale: ['lit'] },
  teagarden: { kind: 'signature', cost: 'standard', slots: 1, fromId: 15 },
  nightclinic: { kind: 'signature', cost: 'standard', lit: 2, capacity: 1, scale: ['lit', 'capacity'] },
  dispensary: { kind: 'signature', cost: 'standard', capacity: 1, cells: 3, scale: ['capacity'] },
  hotspring: { kind: 'signature', cost: 'standard', capacity: 2, water: 1, scale: ['capacity'] },
  afterschool: { kind: 'signature', cost: 'standard', boost: 0.05, scale: ['boost'] },
  neon: { kind: 'signature', cost: 'standard', lit: 3, noise: 1, scale: ['lit'] },
  rooftopcourt: { kind: 'signature', cost: 'standard', capacity: 1, scale: ['capacity'] },
  shaded: { kind: 'signature', cost: 'standard', capacity: 1, cells: 2, scale: ['capacity'] },
  panorama: { kind: 'signature', cost: 'standard', reach: 4, scale: ['reach'] },
  greywater: { kind: 'signature', cost: 'standard', spring: 0.25, scale: ['spring'] },
  express: { kind: 'signature', cost: 'standard', range: 2, scale: ['range'] },
  repairshop: { kind: 'signature', cost: 'standard', cut: 1, scale: ['cut'] },
  gossip: { kind: 'signature', cost: 'standard', happy: 0.1, scale: ['happy'] },
  greenhouse: { kind: 'signature', cost: 'standard', cells: 2, speed: 0.25, skip: 'growth is a stored time share; a speed set by where pieces stand would run growth backwards when one moves' },
  condenser: { kind: 'signature', cost: 'standard', spring: 0.25, scale: ['spring'] },
  growlights: { kind: 'signature', cost: 'standard', cells: 2 },
  selfcleaning: { kind: 'signature', cost: 'standard', water: 0.25, clean: 0.5, scale: ['clean'] },
  tracker: { kind: 'signature', cost: 'standard', boost: 0.25, cells: 1, scale: ['boost'] },
  silent: { kind: 'signature', cost: 'standard', skip: 'a turbine is neither industry nor noisy, so it would change nothing' },
  tallmast: { kind: 'signature', cost: 'standard', floors: 1, scale: ['floors'] },
  selfwatering: { kind: 'signature', cost: 'standard', slots: 3, skip: 'seed slots live only on basic plot pieces; an owned piece has no plot store' },
  overflow: { kind: 'signature', cost: 'standard', spring: 0.25, scale: ['spring'] },
  warmlight: { kind: 'signature', cost: 'standard' },
  searchlight: { kind: 'signature', cost: 'standard', light: 2, glare: 1, scale: ['light'] },
  solarlamp: { kind: 'signature', cost: 'standard' },
  quietpump: { kind: 'signature', cost: 'standard' },
  booster: { kind: 'signature', cost: 'standard', head: 1, power: 0.25, scale: ['head'] },
  longline: { kind: 'signature', cost: 'standard', reach: 2, scale: ['reach'] },
  splitter: { kind: 'signature', cost: 'standard', lines: 1, scale: ['lines'] },
  cleanburn: { kind: 'signature', cost: 'standard' },
  overdrive: { kind: 'signature', cost: 'standard', power: 1, cells: 2, scale: ['power'] },
  seedexchange: { kind: 'signature', cost: 'standard', cut: 1, cells: 2, scale: ['cut'], fromId: 15 },
  planterlip: { kind: 'signature', cost: 'standard', slots: 1, less: 0.25, fromId: 15 },
  twinrotor: { kind: 'signature', cost: 'standard', boost: 0.3, noise: 1, scale: ['boost'], fromId: 15 },
}; // draft: kind, families or service categories it rolls on, cost class (free, standard, premium, bargain: half price) and values by rarity; fromId: first owned piece id that may roll it, so older rolls stay; demand: units per footprint cell by utility, replacing SERVICE_DEMAND; signature: rolled only from SIGNATURE_POOLS, the stats in scale grow with rarity; skip: not built yet
export const SIGNATURE_CHANCE = { common: 0.4, rare: 0.6, landmark: 0.8, exotic: 1 }; // draft (Run M2): chance a piece with a signature pool rolls from it instead of the shared functions
export const SIGNATURE_SCALE = { common: 1, rare: 1.5, landmark: 2, exotic: 3 }; // draft (Run M2): signature values times this by rarity
export const SIGNATURE_STEPS = { upTo: 1, lit: 1, capacity: 1, boost: 0.05, reach: 1, spring: 0.25, range: 1, cut: 1, happy: 0.05, clean: 0.25, floors: 1, light: 1, head: 1, lines: 1, power: 0.25 }; // scaled signature values round to these
export const SIGNATURE_POOLS = {
  canteen: ['soupkitchen'], foodstall: ['latenight'], teahouse: ['teagarden'], clinic: ['nightclinic'], pharmacy: ['dispensary'], bathhouse: ['hotspring'],
  school: ['afterschool'], library: ['readingroom'], arcade: ['neon'], gym: ['rooftopcourt'], playground: ['shaded'], lookout: ['panorama'],
  laundromat: ['greywater'], courier: ['express'], workshop: ['repairshop'], barber: ['gossip'], shrine: ['shrineofcalm'], plant: ['greenhouse', 'condenser', 'growlights', 'seedexchange'],
  solar: ['selfcleaning', 'tracker'], turbine: ['silent', 'tallmast', 'twinrotor'], raincatcher: ['selfwatering', 'overflow', 'planterlip'], floodlight: ['warmlight', 'searchlight', 'solarlamp'],
  pumproom: ['quietpump', 'booster'], smallpump: ['booster'], pumptank: ['booster'], powerroom: ['longline', 'splitter'], generator: ['cleanburn', 'overdrive'],
}; // draft (Run M2): traits only this family rolls; skipped ones are never rolled; Quiet only on the pump room, the one noisy pump
export const SIGNATURE_SHADE_FAMILIES = ['planter']; // Shaded: pieces that give shade (there is no tree piece)
export const SIGNATURE_CALM = ['cleanburn']; // traits whose piece never counts as industry or smoke
export const SIGNATURE_HUSHED = ['quietpump']; // traits whose piece never counts as noise
export const SIGNATURE_SOURCES = ['greywater', 'condenser', 'overflow']; // traits that add a water source port
export const SIGNATURE_PLANTERS = ['teagarden', 'planterlip']; // traits with a built-in planter box of seed slots (Run M3)
export const PLANTER_BOX_SLOTS = 1; // seed slots across a built-in planter box
export const PLANTER_BOX_READS = 'planter'; // plot type crops read a planter box as
export const PLANTER_BOX_MM = [2.2, 0.4, 2.4, 0.5]; // built-in planter box half size, wall, height, soil below the rim
export const PLANTER_BOX_AT = { teahouse: [9, 9, 1.6], raincatcher: [5, 5, 2] }; // box middle in the piece's first cell and its floor, mm
export const SERVICE_RENT = 1; // draft: Bricks of rent per resident a working amenity serves
export const SERVICE_RANGE = { spirit: 2, care: 3, services: 3, food: 4, learning: 4, leisure: 5 }; // draft (Run F4): cells from an amenity to a served home, by category
export const ENTRANCE_PORT_WEIGHT = 0.5; // draft: extra pick weight of a face with a port when an amenity's entrance is rolled (each face weighs 1)
export const EXTRA_NEED_TIERS = { easy: ['water', 'power', 'quiet', 'lit'], medium: ['staff', 'farm', 'open', 'nextto'], hard: ['walk', 'high'] }; // draft: extra amenity requirements by how hard they are
export const EXTRA_NEED_RULES = {
  common: { counts: [0, 1], weights: [0.85, 0.15], tiers: ['easy'], hard: 0 },
  rare: { counts: [1], weights: [1], tiers: ['easy', 'medium'], hard: 0 },
  landmark: { counts: [1, 2], weights: [0.5, 0.5], tiers: ['easy', 'medium', 'hard'], hard: 0 },
  exotic: { counts: [2, 3], weights: [0.5, 0.5], tiers: ['easy', 'medium', 'hard'], hard: 1 },
}; // draft: extra requirements by rarity: how many (weighted), from which tiers, at least this many hard ones
export const EXTRA_NEED_CELLS = { quiet: 2, farm: 3, nextto: 2, lit: 2 }; // draft: cells each extra requirement measures within
export const EXTRA_NEED_HIGH_FLOOR = 3; // draft: the high floor requirement, this floor or higher (floors count from 1)
export const RANGE_MODIFIER_CHANCE = { common: 0.2, rare: 0.35, landmark: 0.5, exotic: 1 }; // draft: chance an amenity rolls a range modifier
export const RANGE_MODIFIERS = { wide: { range: 1 }, long: { range: 2, power: true }, close: { range: -1, capacity: 1 } }; // draft: Wide reach, Long reach (needs power), Close-knit
export const SERVICE_CAPACITY = { common: 2, rare: 3, landmark: 5, exotic: 8 }; // draft: residents an amenity serves
export const SERVICE_CAPACITY_PER_CELL = 1; // draft: more served per footprint cell past the first
export const SERVICE_FARM_BONUS = 2; // draft: Food capacity added by a farm or planter nearby
export const SERVICE_FARM_CELLS = 3; // draft: cells a farm or planter counts within for Food
export const SERVICE_FARM_FAMILIES = ['farm', 'planter']; // farms and planters for the Food bonus
export const SERVICE_STAFF = 3; // draft: housed residents within range a Learning amenity needs
export const SERVICE_DEMAND = { water: 0.25, power: 0.25 }; // draft: units an amenity draws per footprint cell for each utility it needs; a function's own demand replaces it
export const SERVICE_CATEGORIES = {
  care: ['clinic', 'pharmacy', 'bathhouse'],
  food: ['foodstall', 'canteen', 'teahouse'],
  learning: ['school', 'library'],
  leisure: ['arcade', 'gym', 'playground', 'lookout'],
  services: ['laundromat', 'courier', 'workshop', 'barber'],
  spirit: ['shrine'],
}; // service categories; a resident counts once per category
export const SERVICE_NEEDS = {
  clinic: ['water', 'power'], pharmacy: ['water', 'power'], bathhouse: ['water', 'power'],
  foodstall: ['water'], canteen: ['water'], teahouse: ['water'],
  school: ['power', 'staff'], library: ['power', 'staff'],
  arcade: ['power'], gym: ['power'], playground: ['ground'], lookout: ['open'],
  laundromat: ['water'], courier: ['power'], workshop: ['power'], barber: ['power'],
  shrine: [],
}; // what makes an amenity work: water, power (through its ports), staff, ground (ground floor or terrace), open (nothing above); extra ones roll from EXTRA_NEED_TIERS

// Release
export const ARCH_TRIES = { unit: [0, 0, 0], block: [2, 3, 4], mega: [1, 1, 2] }; // draft: arches the generator adds across gaps, by scale and density
export const VERSION = "0.4.56"; // shown on the title stamp and the profile menu
export const FEEDBACK_URL = ''; // feedback form address for the About sheet; empty shows a placeholder (Ken to fill in)
export const SITE_URL = 'https://kenchollacoop2005.github.io/Arco/'; // public address; share tags in index.html follow it (tools/site-address.js)
export const PHONE_SHORT_SIDE_MAX = 760; // touch screens this short or shorter get the phone card

// Amenity colours by category, life layer only (render, never printed)
export const AMENITY_COLOURS = {
  careTeal: 0x8fc4b8, // Care: pale teal
  careWhite: 0xf3f1ea, // Care: white
  foodRed: 0xb63a2a, // Food: warm red
  foodOchre: 0xd49a2c, // Food: ochre
  learnBlue: 0x2c5b8f, // Learning: blueprint blue
  learnPale: 0xd6e2ee, // Learning: pale blue paper
  leisurePink: 0xe0457b, // Leisure: bright pink
  leisureLime: 0x9ccc3c, // Leisure: lime
  leisureCyan: 0x34b3d0, // Leisure: cyan
  serviceYellow: 0xe8b923, // Services: utility yellow
  serviceGrey: 0x5f6469, // Services: grey
  spiritRed: 0xd8432a, // Spirit: vermilion
  careCross: 0x3f9a62, // Pharmacy: green cross
  leisureNeon: 0xff7aa8, // Leisure: lit sign tubes, glow at night
};
export const AMENITY_REACH_MM = 6; // farthest an amenity part reaches past its cells
export const AMENITY_CAP_SHARE = 0.75; // share of lone amenities showing their roof feature
export const AMENITY_DETAIL_CHANCE = 0.7; // chance each optional life detail appears
export const AMENITY_TONE_STEPS = [0, 0.12, -0.12]; // accent tone shifts, share toward white or black
export const AMENITY_FIXED_TONES = ['leisureNeon', 'careCross']; // colours that never shift
export const AMENITY_AWNING_REACH = [0.75, 1]; // awning reach share range
export const DEBUG_HASH = '#debug-animations'; // the one route to the animation replays, linked from nowhere
export const DEBUG_OFFLINE = ['owned', 'reward', 'pickReward', 'openDelivery']; // endpoints the replays never reach
export const MODULE_TEST_HASH = '#debug-modules'; // the one route to the module test page, linked from nowhere
export const MODULE_TEST_SUPPLY = 999; // units every source gives with unlimited supply on
export const MODULE_TEST_INSTANT_MS = 864e6; // how far back a plant is set when grown instantly
export const MODULE_TEST_SEED = 4242; // Arcology seed of the test plinth
export const MODULE_TEST_STREAM = { line: -4, from: 2, to: -6 }; // test stream: cell column x, first and rim cell y, flowing south
