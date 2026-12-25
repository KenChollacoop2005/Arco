import {
  POINTS, ARCOLOGY_BASE_BRICKS, ARCOLOGY_SHELTER_PER_SLOT, ARCOLOGY_RENT, ARCOLOGY_DREAM_RENT, ARCOLOGY_MAIN_LIFT, ARCOLOGY_PUMP_HEAD, HEAD_PER_STORY_UP,
  HAPPY_SCORE_START, HAPPY_SCORE_WANT, HAPPY_SCORE_HATE, RENT_DROP_PER_POINT, RENT_FLOOR_PERCENT, RENT_BONUS_PERCENT, PERK_CHANCE,
  OFFER_BASE, DELIVERY_CHANCE, OWNED_CAPS, SYNC_CAPS, SERVICE_RANGE, AMENITY_NEAR_CELLS, PLOT_TYPES, CROP_PITY_TRIES, CROP_CHANCE,
  RESIDENT_LIKE_BOOST, FAVOURITE_AMENITY_BOOST, ARCOLOGY_SLOT_DEMAND, ARCOLOGY_SOURCE_BRICKS, ARCOLOGY_WATER_SUPPLY,
} from '../config.js';

// Help pages as data: each section can later become one tutorial card. All text is draft.
// Text: {name} fills a number from helpValues; [[page|label]] links another page, [[page#section|label]] a section.

const percent = (share) => `${Math.round(share * 100)}%`;

// Numbers the pages name, read from config
export const helpValues = () => ({
  needMet: POINTS.needMet, needMissed: Math.abs(POINTS.needMissed), wantMet: POINTS.wantMet, wantMissed: Math.abs(POINTS.wantMissed),
  hateTriggered: Math.abs(POINTS.hateTriggered), dreamMet: POINTS.dreamMet, happyBonus: POINTS.happy, unusedPiece: POINTS.unusedPiece,
  unusedCap: POINTS.unusedCap, demolition: Math.abs(POINTS.demolition), siteMove: Math.abs(POINTS.siteMove),
  baseBricks: ARCOLOGY_BASE_BRICKS, shelter: ARCOLOGY_SHELTER_PER_SLOT, rentCommon: ARCOLOGY_RENT.common, rentRare: ARCOLOGY_RENT.rare,
  rentLandmark: ARCOLOGY_RENT.landmark, rentExotic: ARCOLOGY_RENT.exotic, dreamRentExotic: ARCOLOGY_DREAM_RENT.exotic,
  happyStart: HAPPY_SCORE_START, happyWant: HAPPY_SCORE_WANT, happyHate: HAPPY_SCORE_HATE, rentDrop: RENT_DROP_PER_POINT,
  rentFloor: RENT_FLOOR_PERCENT, rentTop: RENT_BONUS_PERCENT[RENT_BONUS_PERCENT.length - 1] - 100,
  perkCommon: percent(PERK_CHANCE.common), perkRare: percent(PERK_CHANCE.rare),
  offerCommon: percent(OFFER_BASE.common), offerExotic: percent(OFFER_BASE.exotic), deliveryChance: percent(DELIVERY_CHANCE),
  capResidents: OWNED_CAPS.residents, capPieces: OWNED_CAPS.pieces, capDeliveries: OWNED_CAPS.deliveries, capDesigns: SYNC_CAPS.collection,
  mainLift: ARCOLOGY_MAIN_LIFT, pumpHead: ARCOLOGY_PUMP_HEAD.smallpump, headPerStory: HEAD_PER_STORY_UP,
  pumpFloors: Math.floor(ARCOLOGY_PUMP_HEAD.smallpump / HEAD_PER_STORY_UP), joinedFloors: ARCOLOGY_MAIN_LIFT + Math.floor(ARCOLOGY_PUMP_HEAD.smallpump / HEAD_PER_STORY_UP),
  sourceBricks: ARCOLOGY_SOURCE_BRICKS.water, sourceSlots: ARCOLOGY_WATER_SUPPLY.tank / ARCOLOGY_SLOT_DEMAND.water,
  rangeSpirit: SERVICE_RANGE.spirit, rangeLeisure: SERVICE_RANGE.leisure, nearCells: AMENITY_NEAR_CELLS,
  planterSlots: PLOT_TYPES.planter.slots, plotSlots: PLOT_TYPES.farmplot.slots, hydroSlots: PLOT_TYPES.hydro.slots, hydroUnlock: PLOT_TYPES.hydro.unlock,
  hydrofullUnlock: PLOT_TYPES.hydrofull.unlock, rareChance: percent(CROP_CHANCE[4]), pityTries: CROP_PITY_TRIES,
  likeBoost: RESIDENT_LIKE_BOOST, favouriteBoost: FAVOURITE_AMENITY_BOOST,
});

export const HELP_PAGES = [
  {
    id: 'start', title: 'Getting started', words: 'begin new first menu daily arcology collection sandbox',
    sections: [
      { id: 'what', heading: 'What Arco is', text: [
        'Arco is a set of small concrete buildings on a round plinth. You place pieces, draw water and power lines between them, and find homes for residents who each want different things.',
        'There are four places to play, all reached from the main menu: the [[daily|Daily]], your [[arcology|Arcology]], the [[collection|Collection]] and the [[sandbox|Sandbox]].',
      ] },
      { id: 'first', heading: 'A good first hour', text: [
        'Start with How to play on the main menu: four short lessons that walk through placing pieces, lines and residents.',
        'Then play the [[daily|Daily]]. When it is scored you may be offered a resident to sign. Signed residents go to your [[collection|Collection]], and from there into your [[arcology|Arcology]].',
      ] },
      { id: 'controls', heading: 'Moving around', text: [
        'Drag to turn the camera, scroll to zoom and right drag to pan. Click a piece to inspect it. R turns the piece you are placing, and Esc stops placing.',
        'The controls in the bottom right undo, redo, zoom and reset the view. Double click empty space to reset the view too.',
      ] },
    ],
  },
  {
    id: 'daily', title: 'The Daily', words: 'puzzle par score points sign signing offer application permit delivery reward midnight',
    sections: [
      { id: 'goal', heading: 'The goal', text: [
        'Every day there is one new puzzle, the same for everyone. You get a site, a tray of pieces and a list of residents. Give each resident a home that meets their needs and as many of their wants as you can, away from the things they hate.',
        'A new Daily starts at midnight Eastern time.',
      ] },
      { id: 'score', heading: 'Score', text: [
        'Each resident adds points: +{needMet} for each need met and -{needMissed} for each need missed, +{wantMet} for each want met and -{wantMissed} for each want missed, -{hateTriggered} for each hate nearby and +{dreamMet} for a dream. A resident with every want met, no hate and their dream met if they have one adds +{happyBonus} more.',
        'Each tray piece you leave unused adds +{unusedPiece}, up to +{unusedCap}. Taking a piece the site came with off the plinth costs {demolition}, and moving or turning one costs {siteMove}.',
      ] },
      { id: 'par', heading: 'Par', text: [
        'Par is a score the game found itself for that day. The score bar shows your points as a share of par, with a flag at par. Beating par is not needed, but it raises your chances of an offer.',
        'After scoring, Show par lays out the layout behind par so you can compare.',
      ] },
      { id: 'signing', heading: 'Signing a resident', text: [
        'A scored Daily gives you one chance to sign a resident. The application on your results shows each resident\'s chance: a base by rarity ({offerCommon} for a Common, down to {offerExotic} for an Exotic), plus happiness and any [[residents#perks|perks]], times your score against par.',
        'Only one resident can be signed per Daily, even when several are approved. Approved residents you do not accept lapse at midnight Eastern.',
        'Signed residents join your [[collection|Collection]], and you can give them a home in your [[arcology|Arcology]].',
      ] },
      { id: 'delivery', heading: 'Permit Deliveries', text: [
        'A scored Daily can also bring a Permit Delivery, a parcel with one piece inside. The base chance is {deliveryChance}, times your score against par. A Permit Delivery never lapses: open it in the [[collection|Collection]] whenever you like.',
      ] },
    ],
  },
  {
    id: 'residents', title: 'Residents', words: 'needs wants hates dreams happiness rent perks notices leave rarity common rare landmark exotic',
    sections: [
      { id: 'needs', heading: 'Needs, wants, hates and dreams', text: [
        'Needs come first: water and power reaching their home along the lines you draw. A home that gets less than it needs counts as having none.',
        'Wants are things they would like nearby, such as an amenity, light or company. Hates are things they do not want nearby. Hover a line on a resident card for exactly what counts and how it is measured.',
        'An Exotic resident also has a dream, often a tall building or a special view. Rarer residents bring more wants and hates.',
      ] },
      { id: 'amenities', heading: 'Named amenities', text: [
        'A want can name one amenity, such as an arcade. In the [[arcology|Arcology]] any working amenity of the same kind in reach meets it, and the line says so. The named amenity itself is their favourite and adds +{favouriteBoost} happiness.',
      ] },
      { id: 'happiness', heading: 'Happiness and rent', text: [
        'In the [[arcology|Arcology]] each resident starts at {happyStart}. Each unmet want takes {happyWant} off, each hate nearby takes {happyHate} off, and boosts from perks, pieces and liked crops add theirs.',
        'Rent follows happiness at your last filing. At {happyStart} a resident pays full rent. Each point under that takes {rentDrop}% off, never below {rentFloor}%, and points over it add up to {rentTop}% more.',
        'The ? beside a resident\'s rent shows their breakdown, line by line.',
      ] },
      { id: 'perks', heading: 'Perks', text: [
        'Some residents come with a perk: Commons {perkCommon} of the time, Rares {perkRare}, and Landmarks and Exotics always. A perk works once its resident is housed in plans you have filed.',
        'Hover a perk on a card, in the inspector or in Active perks to see where it reaches: a green outline on the plinth, the pieces it touches and the residents it helps, even with resident pins turned off.',
      ] },
      { id: 'notices', heading: 'Notices', text: [
        'When you file plans, each resident is checked against their wants and hates. One who is unhappy gets a notice and leaves at midnight Eastern, whatever you change after. Former residents are listed in the [[collection|Collection]].',
        'Before you file, the unfiled list beside File plans shows who changed: red when a need is missing, green when they are perfectly happy, and yellow for anything in between.',
      ] },
    ],
  },
  {
    id: 'building', title: 'Building', words: 'modules pieces ports lines pipes wires water power pump lift head main bridge stairs arch walk',
    sections: [
      { id: 'modules', heading: 'Pieces and modules', text: [
        'Every piece sits on a grid of cells, one story tall per level. Pieces stack and join where their faces meet. A piece that would float or overhang too far is refused, and the inspector says why.',
      ] },
      { id: 'ports', heading: 'Ports and lines', text: [
        'Ports are the small fittings on a piece: blue for water in and out, yellow for power. Click a port to start a line, click to add a bend, and click a lit port to finish. Backspace takes back a bend and Esc cancels.',
        'Each line has a length and bend limit, shown while you draw. Select a line and press Cut, or Delete, to remove it. L shows every port and line.',
      ] },
      { id: 'water', heading: 'Water, pumps and lift', text: [
        'Water runs downhill for free. Going up spends head: {headPerStory} for every story it rises. A pump gives {pumpHead} head, enough for {pumpFloors} floors, and needs power.',
        'In the [[arcology|Arcology]] the Water main has its own pump that lifts its water up to {mainLift} floors. Place a pump straight against a Water main outlet and the two join: the main pipes into the pump and water rises up to {joinedFloors} floors. Moving either piece undoes the join.',
      ] },
      { id: 'power', heading: 'Power', text: [
        'Power comes from the Core, solar panels and generator rooms, along the lines you draw. A relay passes power on to pieces further away.',
      ] },
      { id: 'walking', heading: 'Bridges, stairs and arches', text: [
        'Bridges join two pieces across a gap, stairs join one floor to the next, and arches let a path pass under. In the [[arcology|Arcology]] they are in the Decor tab and count as decor pieces for the Mason perk.',
      ] },
    ],
  },
  {
    id: 'arcology', title: 'The Arcology', words: 'bricks capacity filing file plans amenities services traits functions skins core supply',
    sections: [
      { id: 'bricks', heading: 'Bricks and capacity', text: [
        'Bricks are space to build, not money. You start with {baseBricks}, and every housed resident adds rent: {rentCommon} for a Common up to {rentExotic} for an Exotic at full rent. Nothing piles up over time.',
        'Every piece uses Bricks while it stands, by its size in cells, and homes use {shelter} more for each resident they hold. Click the Bricks bar for the full breakdown.',
      ] },
      { id: 'filing', heading: 'Filing plans', text: [
        'Everything is a draft until you press File plans. Filing sets rent and checks every resident. See [[residents#notices|notices]] for what happens to an unhappy one.',
      ] },
      { id: 'supply', heading: 'The Core and supply', text: [
        'The Core in the middle of the plinth is fixed and supplies your first homes. For more, place a Water main or a generator room ({sourceBricks} Bricks, enough for {sourceSlots} residents each) and draw lines from it. See [[building#water|water and lift]].',
      ] },
      { id: 'amenities', heading: 'Amenities and services', text: [
        'Amenities such as a gym, clinic or shrine serve homes within their range, from {rangeSpirit} cells for spirit up to {rangeLeisure} for leisure. Some need water or power to work, and the inspector lists what is missing.',
      ] },
      { id: 'traits', heading: 'Traits and functions', text: [
        'Owned pieces can carry a function, such as a grow light or a quiet room, that changes what is nearby. Rarer pieces have stronger ones. The inspector shows each function and its reach.',
      ] },
      { id: 'skins', heading: 'Skins', text: [
        'Pick an owned piece and press Change skin to wear one of your saved designs of the same kind and size. A skin changes the look and which faces join, never the ports or what the piece does, and it never blocks building on top.',
        'Basic slabs and the basic relay have built-in skins of their own.',
      ] },
    ],
  },
  {
    id: 'collection', title: 'The Collection', words: 'cards rarity rarities common rare landmark exotic badges showcase designs owned pieces deliveries former',
    sections: [
      { id: 'cards', heading: 'Cards', text: [
        'The Collection keeps everything you own: residents, unopened [[daily#delivery|Permit Deliveries]], owned pieces, saved designs, visitors and former residents. It holds up to {capResidents} residents, {capPieces} owned pieces, {capDeliveries} deliveries and {capDesigns} saved designs.',
        'Search and sort at the top. Click a card for its details.',
      ] },
      { id: 'rarities', heading: 'Rarities', text: [
        'Residents and pieces come in four rarities: Common, Rare, Landmark and Exotic. Rarer residents pay more rent and want more. Rarer pieces cost more Bricks and carry stronger functions.',
      ] },
      { id: 'badges', heading: 'Badges and showcase', text: [
        'Badges mark things you have done. Pick up to 3 for the showcase on your profile. With none picked it shows your newest 3.',
      ] },
    ],
  },
  {
    id: 'farming', title: 'Farming', words: 'planter plot farm hydroponic hydroponics crops seeds water soil cross breeding field journal grow',
    sections: [
      { id: 'beds', heading: 'Planters, plots and hydroponics', text: [
        'A planter sits on a roof and has {planterSlots} slots. A farm plot sits on the plinth and has {plotSlots}. A scrappy hydroponic ({hydroSlots} slots) opens after {hydroUnlock} discoveries and a full hydroponic after {hydrofullUnlock}. All of them need water, and hydroponics need power too.',
      ] },
      { id: 'crops', heading: 'Water and soil crops', text: [
        'Most crops grow in soil. Water crops grow only in a hydroponic, and a few grow in both. A crop stops growing while its bed is short of water.',
      ] },
      { id: 'cross', heading: 'Cross-breeding', text: [
        'Leave a slot empty next to grown crops. When its neighbours match a known cross, a ? seedling sprouts there. Some crosses also need open light, shade or a certain height.',
        'Click a grown ? to find out what it is. The rarest crosses succeed {rareChance} of the time, and try number {pityTries} always works.',
      ] },
      { id: 'journal', heading: 'The Field Journal', text: [
        'The Field Journal lists every crop you have found and the crosses you know. Pick a seed there and click a slot to plant it.',
        'Some residents like a crop. A liked crop in reach counts as +{likeBoost} happiness.',
      ] },
    ],
  },
  {
    id: 'sandbox', title: 'Sandbox and printing', words: 'sandbox generate print stl export physics stands clearance plates coupon',
    sections: [
      { id: 'sandbox', heading: 'The Sandbox', text: [
        'The Sandbox has no tray and no score. Generate pieces, stack them, save the ones you like to your [[collection|Collection]] as designs, and use those designs as [[arcology#skins|skins]].',
      ] },
      { id: 'checks', heading: 'Will it stand?', text: [
        'The checks panel tests stability, printability and how the connectors fit. Physics drops the whole structure and lists any piece that falls.',
      ] },
      { id: 'print', heading: 'Printing', text: [
        'Export STL writes the selected pieces or the whole structure as parts packed on 180 mm plates, with pegs so they lock together. Print the fit test coupon first and set the clearance to suit your printer.',
        'Print files leave out drawn-only details such as pipes and lettering.',
      ] },
    ],
  },
  {
    id: 'faq', title: 'FAQ', words: 'questions help why problem',
    sections: [
      { id: 'leave', heading: 'Why did a resident leave?', text: [
        'They were unhappy when you last filed plans, so they got a notice and left at midnight Eastern. See [[residents#notices|notices]].',
      ] },
      { id: 'dry', heading: 'Why does a home say it has no water?', text: [
        'Either no line reaches it, or the water ran out of head on the way up. A home that gets less than it needs counts as having none. See [[building#water|water and lift]].',
      ] },
      { id: 'sign', heading: 'Why can I only sign one resident?', text: [
        'Each Daily allows one signing, even when several residents are approved. See [[daily#signing|signing]].',
      ] },
      { id: 'blocked', heading: 'Why can I not place a piece here?', text: [
        'The cell may be taken, the piece may have nothing under it, or it may face an amenity\'s entrance. The note \"Can\'t place\" says which.',
      ] },
      { id: 'saved', heading: 'Is my work saved?', text: [
        'Signed in, your Collection, Arcology and Daily results are kept on your account. Designs you save while signed out stay on this device, and you can add them to your account when you sign in.',
      ] },
    ],
  },
];
