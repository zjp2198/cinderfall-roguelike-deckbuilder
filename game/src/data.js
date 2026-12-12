// Cinderfall content tables: 24 cards, 9 enemies, 8 relics, 3 events.
// A card definition is plain data; the engine interprets the effect fields:
//   dmg/hits   attack damage per hit and how many hits (all = every enemy)
//   block      block gained        draw     cards drawn
//   energy     energy gained       heal     HP restored
//   str        Strength gained     weak/vuln/burn  status applied to target
//   selfBurn   Burn applied to the warden (a price some cards charge)
//   exhaust    removed for the rest of the combat after playing
//   power      {kind, amount} — a persistent combat aura, ticks at turn start
// `up` holds the upgraded overrides; anything missing keeps the base value.
export const CARDS = [
  // ---- attacks (11) ----
  { id: 'strike', name: 'Ember Strike', type: 'attack', rarity: 'common', cost: 1, dmg: 6, up: { dmg: 9 } },
  { id: 'kindle', name: 'Kindle', type: 'attack', rarity: 'common', cost: 1, dmg: 7, burn: 2, up: { dmg: 10, burn: 3 } },
  { id: 'twin', name: 'Twin Sparks', type: 'attack', rarity: 'common', cost: 1, dmg: 4, hits: 2, up: { dmg: 6 } },
  { id: 'sweep', name: 'Cinder Sweep', type: 'attack', rarity: 'common', cost: 1, dmg: 5, all: true, up: { dmg: 8 } },
  { id: 'jab', name: 'Quick Jab', type: 'attack', rarity: 'common', cost: 0, dmg: 3, up: { dmg: 5 } },
  { id: 'lunge', name: 'Ash Lunge', type: 'attack', rarity: 'uncommon', cost: 1, dmg: 8, draw: 1, up: { dmg: 11 } },
  { id: 'brand', name: 'Brand', type: 'attack', rarity: 'uncommon', cost: 1, dmg: 5, vuln: 2, up: { dmg: 8, vuln: 3 } },
  { id: 'backdraft', name: 'Backdraft', type: 'attack', rarity: 'uncommon', cost: 2, dmg: 11, all: true, selfBurn: 1, up: { dmg: 15 } },
  { id: 'pyre', name: 'Pyre Blast', type: 'attack', rarity: 'rare', cost: 3, dmg: 14, all: true, burn: 2, up: { dmg: 19, burn: 3 } },
  { id: 'hammer', name: 'Slag Hammer', type: 'attack', rarity: 'rare', cost: 2, dmg: 14, up: { dmg: 19 } },
  { id: 'immolate', name: 'Immolate', type: 'attack', rarity: 'rare', cost: 2, dmg: 9, burn: 4, up: { dmg: 12, burn: 6 } },
  // ---- skills (10) ----
  { id: 'guard', name: 'Guard', type: 'skill', rarity: 'common', cost: 1, block: 5, up: { block: 8 } },
  { id: 'brace', name: 'Brace', type: 'skill', rarity: 'common', cost: 1, block: 8, up: { block: 11 } },
  { id: 'sidestep', name: 'Sidestep', type: 'skill', rarity: 'common', cost: 0, block: 3, draw: 1, up: { block: 5 } },
  { id: 'study', name: 'Study the Coals', type: 'skill', rarity: 'common', cost: 1, draw: 2, up: { draw: 3 } },
  { id: 'smokescreen', name: 'Smokescreen', type: 'skill', rarity: 'uncommon', cost: 1, block: 4, weak: 2, up: { block: 6, weak: 3 } },
  { id: 'stoke', name: 'Stoke', type: 'skill', rarity: 'uncommon', cost: 1, str: 2, up: { str: 3 } },
  { id: 'secondwind', name: 'Second Wind', type: 'skill', rarity: 'uncommon', cost: 1, heal: 4, exhaust: true, up: { heal: 7 } },
  { id: 'surge', name: 'Surge', type: 'skill', rarity: 'uncommon', cost: 0, energy: 1, exhaust: true, up: { energy: 2 } },
  { id: 'aegis', name: 'Aegis of Ash', type: 'skill', rarity: 'uncommon', cost: 2, block: 14, up: { block: 18 } },
  { id: 'rally', name: 'Rally', type: 'skill', rarity: 'uncommon', cost: 1, block: 5, energy: 1, up: { block: 8 } },
  // ---- powers (3) ----
  { id: 'emberaura', name: 'Ember Aura', type: 'power', rarity: 'uncommon', cost: 1, power: { kind: 'burnAll', amount: 3 }, up: { power: { kind: 'burnAll', amount: 5 } } },
  { id: 'furnaceheart', name: 'Furnace Heart', type: 'power', rarity: 'rare', cost: 2, power: { kind: 'energy', amount: 1 }, up: { cost: 1 } },
  { id: 'stoneskin', name: 'Stoneskin', type: 'power', rarity: 'rare', cost: 1, power: { kind: 'block', amount: 4 }, up: { power: { kind: 'block', amount: 6 } } },
];
export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));
export const RARITY_PRICE = { common: 45, uncommon: 68, rare: 95 };
export const STARTER_DECK = ['strike', 'strike', 'strike', 'strike', 'strike',
  'guard', 'guard', 'guard', 'guard', 'kindle'];

// A card instance in a deck/hand: {uid, id, upgraded}. cardView resolves the
// effective numbers for display and for the engine.
export function cardView(inst) {
  const base = CARD_BY_ID[inst.id];
  if (!inst.upgraded) return base;
  return { ...base, ...base.up, name: base.name + '+' };
}
export function cardText(view) {
  const lines = [];
  if (view.dmg) lines.push(`Deal ${view.dmg}${view.hits > 1 ? ' x' + view.hits : ''}${view.all ? ' to ALL' : ''}.`);
  if (view.block) lines.push(`Gain ${view.block} Block.`);
  if (view.burn) lines.push(`Apply ${view.burn} Burn.`);
  if (view.vuln) lines.push(`Apply ${view.vuln} Vulnerable.`);
  if (view.weak) lines.push(`Apply ${view.weak} Weak.`);
  if (view.str) lines.push(`Gain ${view.str} Strength.`);
  if (view.draw) lines.push(`Draw ${view.draw}.`);
  if (view.energy) lines.push(`Gain ${view.energy} Energy.`);
  if (view.heal) lines.push(`Heal ${view.heal}.`);
  if (view.selfBurn) lines.push(`Burn yourself ${view.selfBurn}.`);
  if (view.power) {
    const p = view.power;
    lines.push(p.kind === 'burnAll' ? `At turn start, deal ${p.amount} to ALL.`
      : p.kind === 'energy' ? `At turn start, gain ${p.amount} Energy.`
      : `At turn start, gain ${p.amount} Block.`);
  }
  if (view.exhaust) lines.push('Exhaust.');
  return lines;
}
export const needsTarget = (view) =>
  !view.all && (view.dmg || view.burn || view.vuln || view.weak);

// Enemy patterns are lists of moves; the engine picks by weight, avoiding
// three repeats of the same move. Move fields mirror card effects plus:
//   summon: enemy id to call in (boss), thorns: reflect amount.
export const ENEMIES = {
  imp: { name: 'Cinder Imp', hp: [11, 15], hue: 18, moves: [
    { kind: 'attack', dmg: 5, w: 3 }, { kind: 'attack', dmg: 3, hits: 2, w: 2 },
    { kind: 'buff', str: 1, w: 1 }] },
  pup: { name: 'Soot Pup', hp: [13, 17], hue: 32, moves: [
    { kind: 'attack', dmg: 6, w: 3 }, { kind: 'attack', dmg: 4, weak: 1, w: 2 }] },
  bat: { name: 'Ember Bat', hp: [11, 14], hue: 265, moves: [
    { kind: 'attack', dmg: 3, hits: 2, w: 3 }, { kind: 'debuff', vuln: 1, w: 1 }] },
  wisp: { name: 'Ash Wisp', hp: [15, 19], hue: 200, moves: [
    { kind: 'attack', dmg: 4, burn: 1, w: 3 }, { kind: 'block', block: 6, w: 2 }] },
  golem: { name: 'Slag Golem', hp: [30, 36], hue: 90, moves: [
    { kind: 'attack', dmg: 8, w: 3 }, { kind: 'block', block: 9, thorns: 2, w: 2 },
    { kind: 'attack', dmg: 7, vuln: 1, w: 2 }] },
  hound: { name: 'Hellhound', hp: [24, 30], hue: 8, moves: [
    { kind: 'attack', dmg: 4, hits: 2, w: 3 }, { kind: 'attack', dmg: 7, burn: 1, w: 2 },
    { kind: 'buff', str: 1, w: 1 }] },
  knight: { name: 'Cinder Knight', hp: [48, 54], hue: 220, elite: true, moves: [
    { kind: 'attack', dmg: 6, hits: 2, w: 3 }, { kind: 'block', block: 10, w: 2 },
    { kind: 'attack', dmg: 10, weak: 1, w: 2 }, { kind: 'buff', str: 2, w: 1 }] },
  bellows: { name: 'Bellows Fiend', hp: [42, 48], hue: 45, elite: true, moves: [
    { kind: 'attack', dmg: 7, burn: 2, w: 3 }, { kind: 'attack', dmg: 5, hits: 3, w: 2 },
    { kind: 'buff', str: 2, w: 1 }, { kind: 'block', block: 8, w: 1 }] },
  furnace: { name: 'The Hollow Furnace', hp: [82, 88], hue: 16, boss: true, moves: [] },
};
// The boss walks a fixed five-step cycle instead of rolling.
export const BOSS_PATTERN = [
  { kind: 'attack', dmg: 11 },
  { kind: 'summon', summon: 'imp' },
  { kind: 'attack', dmg: 16 },
  { kind: 'block', block: 12 },
  { kind: 'attack', dmg: 7, str: 2 },
];

export const RELICS = [
  { id: 'heart', name: 'Ember Heart', price: 150, text: '+8 max HP, heal 8 now.' },
  { id: 'fangs', name: 'Iron Fangs', price: 140, text: 'Start combat with 2 Strength.' },
  { id: 'plating', name: 'Ash Plating', price: 120, text: 'Start combat with 6 Block.' },
  { id: 'battery', name: 'Spark Battery', price: 160, text: '+1 Energy on turn 1.' },
  { id: 'flask', name: 'Mending Flask', price: 130, text: 'Heal 5 after each combat.' },
  { id: 'whetstone', name: 'Whetstone', price: 110, text: 'First attack each combat +4 damage.' },
  { id: 'lens', name: 'Seer Lens', price: 120, text: 'Draw 1 extra card on turn 1.' },
  { id: 'purse', name: 'Gilded Purse', price: 100, text: '+30 gold now, +5 per combat win.' },
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

export const EVENTS = [
  { id: 'shrine', title: 'The Cold Shrine',
    body: 'A shrine of black glass, its bowl empty. An inscription: "Feed the deep, and the deep feeds you."',
    choices: [
      { label: 'Offer 15 gold', hint: 'Gain a relic', need: (run) => run.gold >= 15 },
      { label: 'Walk away', hint: 'Nothing happens' }] },
  { id: 'tinker', title: 'The Tinker',
    body: 'A soot-faced tinker tends a hand-cranked forge. "One card, sharpened free. Or I buy one for scrap."',
    choices: [
      { label: 'Sharpen a card', hint: 'Upgrade a random card' },
      { label: 'Sell a card for scrap', hint: 'Lose a random card, gain 25 gold' },
      { label: 'Walk away', hint: 'Nothing happens' }] },
  { id: 'cache', title: 'The Sealed Cache',
    body: 'A strongbox wedged in a crack of cooling slag. The lid is loose, but the slag is still hot.',
    choices: [
      { label: 'Pry it open carefully', hint: 'Gain 40 gold' },
      { label: 'Reach in bare-handed', hint: 'Take 6 damage, gain 70 gold' },
      { label: 'Leave it', hint: 'Nothing happens' }] },
];
