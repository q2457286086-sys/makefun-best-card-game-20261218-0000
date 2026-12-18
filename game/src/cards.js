// Ember Lantern Duel — card definitions and deck list.
// Every `text` string below is a promise the engine keeps exactly:
//   Guard  — enemy creatures must attack a Guard before the hero.
//   Swift  — may attack on the turn it is played.
//   Spark  — on play, deal 1 damage to the weakest enemy creature, else the enemy hero.
//   Mend   — on play, restore 2 life to your hero (never above 30).
//   Surge  — on play, give your strongest other creature +1 attack (permanent).
// Spell effects are implemented in engine.js castSpell() under the same names.

export const ELEMENTS = {
  Ember: { color: '#e8642c', deep: '#8f2f12', icon: 'flame' },
  Tide:  { color: '#2e8fd6', deep: '#14507e', icon: 'wave' },
  Leaf:  { color: '#4fae4a', deep: '#256b24', icon: 'leaf' },
  Stone: { color: '#9a8a72', deep: '#5d5040', icon: 'gem' },
};

// art: key into the inline-SVG creature portraits in render.js (12 distinct variants).
export const CARDS = {
  emberPup:    { id:'emberPup',    name:'Ember Pup',     kind:'creature', element:'Ember', cost:1, atk:2, hp:1, ability:'Swift', rarity:'common', art:'pup',
                 text:'Swift. May attack the turn it is played.' },
  cinderImp:   { id:'cinderImp',   name:'Cinder Imp',    kind:'creature', element:'Ember', cost:1, atk:1, hp:2, ability:'Spark', rarity:'common', art:'imp',
                 text:'Spark. On play, deal 1 damage to the weakest enemy creature, else the enemy hero.' },
  tideMinnow:  { id:'tideMinnow',  name:'Tide Minnow',   kind:'creature', element:'Tide',  cost:1, atk:1, hp:2, ability:'Mend',  rarity:'common', art:'fish',
                 text:'Mend. On play, restore 2 life to your hero.' },
  leafSprout:  { id:'leafSprout',  name:'Leaf Sprout',   kind:'creature', element:'Leaf',  cost:2, atk:2, hp:3, ability:'Surge', rarity:'common', art:'sprout',
                 text:'Surge. On play, give your strongest other creature +1 attack.' },
  stonePebble: { id:'stonePebble', name:'Stone Pebble',  kind:'creature', element:'Stone', cost:2, atk:1, hp:4, ability:'Guard', rarity:'common', art:'pebble',
                 text:'Guard. Enemies must attack a Guard before your hero.' },
  emberFox:    { id:'emberFox',    name:'Ember Fox',     kind:'creature', element:'Ember', cost:2, atk:3, hp:2, ability:null,    rarity:'common', art:'fox',
                 text:'A quick spark in the dark.' },
  tideTurtle:  { id:'tideTurtle',  name:'Tide Turtle',   kind:'creature', element:'Tide',  cost:3, atk:2, hp:5, ability:'Guard', rarity:'rare',   art:'turtle',
                 text:'Guard. Enemies must attack a Guard before your hero.' },
  leafStag:    { id:'leafStag',    name:'Leaf Stag',     kind:'creature', element:'Leaf',  cost:3, atk:3, hp:3, ability:'Surge', rarity:'rare',   art:'stag',
                 text:'Surge. On play, give your strongest other creature +1 attack.' },
  cinderWhelp: { id:'cinderWhelp', name:'Cinder Whelp',  kind:'creature', element:'Ember', cost:3, atk:4, hp:2, ability:'Swift', rarity:'rare',   art:'whelp',
                 text:'Swift. May attack the turn it is played.' },
  stoneOwl:    { id:'stoneOwl',    name:'Stone Owl',     kind:'creature', element:'Stone', cost:3, atk:2, hp:4, ability:'Mend',  rarity:'rare',   art:'owl',
                 text:'Mend. On play, restore 2 life to your hero.' },
  tideSerpent: { id:'tideSerpent', name:'Tide Serpent',  kind:'creature', element:'Tide',  cost:4, atk:4, hp:4, ability:'Spark', rarity:'rare',   art:'serpent',
                 text:'Spark. On play, deal 1 damage to the weakest enemy creature, else the enemy hero.' },
  emberRam:    { id:'emberRam',    name:'Ember Ram',     kind:'creature', element:'Ember', cost:4, atk:5, hp:3, ability:null,    rarity:'rare',   art:'ram',
                 text:'It charges first and glows later.' },
  leafGuardian:{ id:'leafGuardian',name:'Leaf Guardian', kind:'creature', element:'Leaf',  cost:4, atk:3, hp:6, ability:'Guard', rarity:'epic',   art:'guardian',
                 text:'Guard. Enemies must attack a Guard before your hero.' },
  stoneGolem:  { id:'stoneGolem',  name:'Stone Golem',   kind:'creature', element:'Stone', cost:5, atk:5, hp:6, ability:'Guard', rarity:'epic',   art:'golem',
                 text:'Guard. Enemies must attack a Guard before your hero.' },
  emberDragonet:{id:'emberDragonet',name:'Ember Dragonet',kind:'creature',element:'Ember', cost:5, atk:6, hp:4, ability:'Swift', rarity:'epic',   art:'dragon',
                 text:'Swift. May attack the turn it is played.' },
  tideLeviathan:{id:'tideLeviathan',name:'Tide Leviathan',kind:'creature',element:'Tide',  cost:6, atk:7, hp:7, ability:null,    rarity:'epic',   art:'leviathan',
                 text:'The deep answers when the lantern dims.' },

  emberBolt:   { id:'emberBolt',   name:'Ember Bolt',    kind:'spell', element:'Ember', cost:2, effect:'damage3', rarity:'common', art:'bolt',
                 text:'Deal 3 damage to an enemy creature.' },
  lanternGlow: { id:'lanternGlow', name:'Lantern Glow',  kind:'spell', element:'Leaf',  cost:2, effect:'heal4',   rarity:'common', art:'glow',
                 text:'Restore 4 life to your hero.' },
  secondWind:  { id:'secondWind',  name:'Second Wind',   kind:'spell', element:'Tide',  cost:3, effect:'draw2',   rarity:'rare',   art:'wind',
                 text:'Draw 2 cards.' },
  kindle:      { id:'kindle',      name:'Kindle',        kind:'spell', element:'Ember', cost:2, effect:'buff22',  rarity:'rare',   art:'kindle',
                 text:'Give a friendly creature +2 attack and +2 health.' },
  frostbite:   { id:'frostbite',   name:'Frostbite',     kind:'spell', element:'Tide',  cost:2, effect:'freeze',  rarity:'rare',   art:'frost',
                 text:'Freeze an enemy creature. It skips its next attack.' },
  emberNova:   { id:'emberNova',   name:'Ember Nova',    kind:'spell', element:'Ember', cost:4, effect:'nova2',   rarity:'epic',   art:'nova',
                 text:'Deal 2 damage to all enemy creatures.' },
};

// 24-card deck: 16 creatures + 8 spells. Both duelists use this same list.
export const DECK_LIST = [
  'emberPup', 'cinderImp', 'tideMinnow', 'leafSprout', 'stonePebble', 'emberFox',
  'tideTurtle', 'leafStag', 'cinderWhelp', 'stoneOwl', 'tideSerpent', 'emberRam',
  'leafGuardian', 'stoneGolem', 'emberDragonet', 'tideLeviathan',
  'emberBolt', 'emberBolt', 'lanternGlow', 'secondWind', 'secondWind',
  'kindle', 'frostbite', 'emberNova',
];

export const HERO_LIFE = 30;
export const MAX_MANA = 8;
export const HAND_LIMIT = 7;
export const LANES = 3;
