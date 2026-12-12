// Cinderfall rules engine: run state, map generation, combat, rewards,
// shop/event/rest resolution. No DOM here — the renderer and the headless
// tests both drive this same code, so what is tested is what is played.
import { makeRng } from './rng.js';
import { CARDS, CARD_BY_ID, ENEMIES, BOSS_PATTERN, RELICS, RELIC_BY_ID,
  EVENTS, STARTER_DECK, RARITY_PRICE, cardView, needsTarget } from './data.js';

let uidCounter = 1;
export const newCard = (id, upgraded = false) => ({ uid: uidCounter++, id, upgraded });

export function newRun(seed) {
  const rng = makeRng(seed);
  const run = {
    seed, rng, hp: 70, maxHp: 70, gold: 0,
    deck: STARTER_DECK.map((id) => newCard(id)),
    relics: [], map: buildMap(rng), col: -1, nodeId: null,
    stats: { rooms: 0, kills: 0, cardsPlayed: 0, turns: 0, goldEarned: 0 },
    log: [],
  };
  return run;
}
export const hasRelic = (run, id) => run.relics.includes(id);
function gainGold(run, amount) { run.gold += amount; run.stats.goldEarned += amount; }

// ---- map: 9 columns, 32 rooms -------------------------------------------
export function buildMap(rng) {
  const cols = [];
  const kinds = ['battle', 'battle', 'battle', 'elite', 'rest', 'shop', 'event', 'treasure'];
  for (let c = 0; c < 9; c++) {
    const rows = c === 0 ? 3 : c === 8 ? 1 : 4;
    const col = [];
    for (let r = 0; r < rows; r++) {
      let kind = 'battle';
      if (c === 8) kind = 'boss';
      else if (c > 0) kind = rng.weighted(kinds.map((k) =>
        [k, k === 'battle' ? 42 : k === 'elite' ? (c >= 2 ? 11 : 0) :
          k === 'rest' ? 11 : k === 'shop' ? 9 : k === 'event' ? 13 : 6]));
      col.push({ id: c * 10 + r, col: c, row: r, kind, next: [], done: false });
    }
    cols.push(col);
  }
  cols[4][1].kind = 'rest'; // guaranteed mid-run breather
  for (let c = 0; c < 8; c++) {
    for (const node of cols[c]) {
      const span = cols[c + 1].length;
      const centre = span === 1 ? 0 : Math.round(node.row * (span - 1) / Math.max(1, cols[c].length - 1));
      const targets = cols[c + 1].filter((n) => Math.abs(n.row - centre) <= 1);
      const count = Math.min(targets.length, rng.chance(0.55) ? 2 : 1);
      node.next = rng.shuffle(targets).slice(0, count).map((n) => n.id).sort();
    }
    // every room past the first column needs a parent
    for (const node of cols[c + 1]) {
      const hasParent = cols[c].some((n) => n.next.includes(node.id));
      if (!hasParent) {
        const parent = cols[c].reduce((best, n) =>
          Math.abs(n.row - node.row) < Math.abs(best.row - node.row) ? n : best);
        parent.next = [...new Set([...parent.next, node.id])].sort();
      }
    }
  }
  return cols;
}
export const nodeById = (run, id) => run.map.flat().find((n) => n.id === id);
export function availableNodes(run) {
  if (run.nodeId === null) return run.map[0];
  return nodeById(run, run.nodeId).next.map((id) => nodeById(run, id));
}

// ---- combat --------------------------------------------------------------
function encounterFor(run, kind) {
  const floor = run.col + 1;
  const small = ['imp', 'pup', 'bat', 'wisp'];
  const brute = ['golem', 'hound'];
  if (kind === 'boss') return ['furnace'];
  if (kind === 'elite') return [run.rng.pick(['knight', 'bellows'])];
  if (floor <= 2) return run.rng.shuffle(small).slice(0, run.rng.int(2, 3));
  if (floor <= 5) return run.rng.chance(0.5)
    ? [run.rng.pick(brute), run.rng.pick(small)]
    : run.rng.shuffle(small).slice(0, 3);
  return run.rng.chance(0.4)
    ? [run.rng.pick(brute), run.rng.pick(small), run.rng.pick(small)]
    : [run.rng.pick(brute), run.rng.pick(brute)];
}
function makeEnemy(run, id) {
  const def = ENEMIES[id];
  const tiers = Math.floor(run.col / 3);
  const hp = Math.round(run.rng.int(def.hp[0], def.hp[1]) * (1 + 0.06 * tiers));
  return { uid: uidCounter++, id, name: def.name, hue: def.hue, hp, maxHp: hp,
    block: 0, str: 0, weak: 0, vuln: 0, burn: 0, thorns: 0,
    elite: !!def.elite, boss: !!def.boss, patternStep: 0, lastMoves: [], intent: null };
}
export function startCombat(run, kind) {
  const combat = {
    kind, turn: 0, energy: 3, powers: [], firstAttackDone: false,
    enemies: encounterFor(run, kind).map((id) => makeEnemy(run, id)),
    drawPile: run.rng.shuffle(run.deck), hand: [], discard: [], exhausted: [],
    player: { block: 0, str: 0, weak: 0, vuln: 0, burn: 0 },
    over: null, log: [],
  };
  if (hasRelic(run, 'fangs')) combat.player.str += 2;
  if (hasRelic(run, 'plating')) combat.player.block += 6;
  for (const e of combat.enemies) rollIntent(run, combat, e);
  beginPlayerTurn(run, combat, true);
  return combat;
}
function scaledDmg(run, dmg) {
  return Math.round(dmg * (1 + 0.04 * Math.floor(run.col / 3)));
}
function rollIntent(run, combat, enemy) {
  if (enemy.boss) {
    let move = BOSS_PATTERN[enemy.patternStep % BOSS_PATTERN.length];
    enemy.patternStep++;
    if (move.kind === 'summon' && combat.enemies.filter((e) => e.hp > 0).length >= 3)
      move = { kind: 'attack', dmg: 9 };
    enemy.intent = { ...move, dmg: move.dmg ? scaledDmg(run, move.dmg) : undefined };
    return;
  }
  const moves = ENEMIES[enemy.id].moves;
  let move = run.rng.weighted(moves.map((m) => [m, m.w]));
  const last = enemy.lastMoves;
  if (last.length >= 2 && last[last.length - 1] === move && last[last.length - 2] === move) {
    const others = moves.filter((m) => m !== move);
    if (others.length) move = run.rng.weighted(others.map((m) => [m, m.w]));
  }
  enemy.lastMoves.push(move);
  enemy.intent = { ...move, dmg: move.dmg ? scaledDmg(run, move.dmg) : undefined };
}
export function intentText(enemy) {
  const m = enemy.intent;
  if (!m) return '';
  if (m.kind === 'summon') return 'Summon';
  const parts = [];
  if (m.dmg) parts.push(`⚔ ${m.dmg + enemy.str}${m.hits > 1 ? '×' + m.hits : ''}`);
  if (m.block) parts.push(`⛨ ${m.block}`);
  if (m.str) parts.push(`+${m.str} Str`);
  if (m.weak) parts.push('Weak');
  if (m.vuln) parts.push('Vuln');
  if (m.burn) parts.push(`Burn ${m.burn}`);
  return parts.join(' · ') || m.kind;
}
// Damage pipeline shared by both sides. Returns HP actually lost.
function dealDamage(run, combat, source, target, base, fx) {
  let dmg = base + (source.str || 0);
  if (source.weak > 0) dmg = Math.floor(dmg * 0.75);
  if (target.vuln > 0) dmg = Math.floor(dmg * 1.5);
  dmg = Math.max(0, dmg);
  const blocked = Math.min(target.block, dmg);
  target.block -= blocked;
  const lost = dmg - blocked;
  if (target === combat.player) {
    run.hp -= lost;
    if (lost > 0) fx.push({ kind: 'hitPlayer', amount: lost });
    if (run.hp <= 0) { run.hp = 0; combat.over = 'defeat'; }
  } else {
    target.hp -= lost;
    if (lost > 0) fx.push({ kind: 'hitEnemy', uid: target.uid, amount: lost });
    if (target.hp <= 0 && !target.counted) { target.counted = true; run.stats.kills++; }
    if (target.thorns > 0 && source === combat.player && lost > 0) {
      run.hp -= target.thorns;
      fx.push({ kind: 'hitPlayer', amount: target.thorns });
      if (run.hp <= 0) { run.hp = 0; combat.over = 'defeat'; }
    }
  }
  return lost;
}
function applyBurnTick(run, combat, who, fx) {
  if (who.burn <= 0 || combat.over) return;
  const amount = who.burn;
  who.burn -= 1;
  if (who === combat.player) {
    run.hp -= amount; fx.push({ kind: 'hitPlayer', amount, burn: true });
    if (run.hp <= 0) { run.hp = 0; combat.over = 'defeat'; }
  } else {
    who.hp -= amount; fx.push({ kind: 'hitEnemy', uid: who.uid, amount, burn: true });
    if (who.hp <= 0 && !who.counted) { who.counted = true; run.stats.kills++; }
  }
}
function drawCards(run, combat, n) {
  for (let i = 0; i < n; i++) {
    if (combat.hand.length >= 10) return;
    if (!combat.drawPile.length) {
      if (!combat.discard.length) return;
      combat.drawPile = run.rng.shuffle(combat.discard);
      combat.discard = [];
    }
    combat.hand.push(combat.drawPile.pop());
  }
}
function beginPlayerTurn(run, combat, first = false) {
  combat.turn++;
  run.stats.turns++;
  combat.player.block = first && hasRelic(run, 'plating') ? combat.player.block : 0;
  const fx = [];
  applyBurnTick(run, combat, combat.player, fx);
  combat.energy = 3 + (first && hasRelic(run, 'battery') ? 1 : 0);
  for (const p of combat.powers) {
    if (p.kind === 'energy') combat.energy += p.amount;
    if (p.kind === 'block') combat.player.block += p.amount;
    if (p.kind === 'burnAll')
      for (const e of combat.enemies.filter((x) => x.hp > 0))
        dealDamage(run, combat, { str: 0, weak: 0 }, e, p.amount, fx);
  }
  checkVictory(run, combat);
  drawCards(run, combat, 5 + (first && hasRelic(run, 'lens') ? 1 : 0));
  return fx;
}
function checkVictory(run, combat) {
  if (!combat.over && combat.enemies.every((e) => e.hp <= 0)) combat.over = 'victory';
}
export function playable(run, combat, inst) {
  return !combat.over && cardView(inst).cost <= combat.energy;
}
export function playCard(run, combat, inst, targetUid) {
  const view = cardView(inst);
  if (!playable(run, combat, inst)) return null;
  const alive = combat.enemies.filter((e) => e.hp > 0);
  let target = alive.find((e) => e.uid === targetUid) || null;
  if (needsTarget(view) && !target) {
    if (alive.length === 1) target = alive[0]; else return null;
  }
  combat.energy -= view.cost;
  combat.hand = combat.hand.filter((c) => c.uid !== inst.uid);
  run.stats.cardsPlayed++;
  const fx = [{ kind: 'play', card: view.name }];
  const p = combat.player;
  if (view.dmg) {
    const bonus = !combat.firstAttackDone && hasRelic(run, 'whetstone') ? 4 : 0;
    combat.firstAttackDone = true;
    const targets = view.all ? alive : [target];
    for (let h = 0; h < (view.hits || 1); h++)
      for (const t of targets)
        if (t.hp > 0) dealDamage(run, combat, p, t, view.dmg + (h === 0 ? bonus : 0), fx);
  }
  const statusTarget = view.all ? null : target;
  if (view.burn) for (const t of view.all ? alive : [statusTarget]) if (t) t.burn += view.burn;
  if (view.vuln && statusTarget) statusTarget.vuln += view.vuln;
  if (view.weak && statusTarget) statusTarget.weak += view.weak;
  if (view.block) p.block += view.block;
  if (view.str) p.str += view.str;
  if (view.energy) combat.energy += view.energy;
  if (view.heal) run.hp = Math.min(run.maxHp, run.hp + view.heal);
  if (view.selfBurn) p.burn += view.selfBurn;
  if (view.power) combat.powers.push({ ...view.power, name: view.name });
  if (view.draw) drawCards(run, combat, view.draw);
  if (view.type === 'power' || view.exhaust) combat.exhausted.push(inst);
  else combat.discard.push(inst);
  combat.log.push(`Played ${view.name}.`);
  checkVictory(run, combat);
  return fx;
}
export function endTurn(run, combat) {
  if (combat.over) return [];
  const fx = [];
  combat.discard.push(...combat.hand);
  combat.hand = [];
  for (const key of ['weak', 'vuln']) if (combat.player[key] > 0) combat.player[key]--;
  for (const enemy of combat.enemies) {
    if (combat.over) break;
    if (enemy.hp <= 0) continue;
    enemy.block = 0;
    applyBurnTick(run, combat, enemy, fx);
    checkVictory(run, combat);
    if (enemy.hp <= 0 || combat.over) continue;
    const m = enemy.intent;
    if (m) {
      if (m.str) enemy.str += m.str;
      if (m.block) enemy.block += m.block;
      if (m.thorns) enemy.thorns = m.thorns;
      if (m.kind === 'summon') {
        const imp = makeEnemy(run, m.summon);
        rollIntent(run, combat, imp);
        combat.enemies.push(imp);
        combat.log.push(`${enemy.name} summons a Cinder Imp!`);
      }
      if (m.dmg) for (let h = 0; h < (m.hits || 1); h++)
        dealDamage(run, combat, enemy, combat.player, m.dmg, fx);
      if (!combat.over) {
        if (m.weak) combat.player.weak += m.weak;
        if (m.vuln) combat.player.vuln += m.vuln;
        if (m.burn) combat.player.burn += m.burn;
      }
      combat.log.push(`${enemy.name}: ${intentText(enemy)}.`);
    }
    for (const key of ['weak', 'vuln']) if (enemy[key] > 0) enemy[key]--;
    if (enemy.hp > 0) rollIntent(run, combat, enemy);
  }
  if (!combat.over) fx.push(...beginPlayerTurn(run, combat));
  checkVictory(run, combat);
  return fx;
}
// Rewards after a won fight. Returns {gold, cards:[inst...], relic|null}.
export function combatRewards(run, combat) {
  let gold = combat.kind === 'elite' ? run.rng.int(35, 45) : run.rng.int(14, 26);
  if (hasRelic(run, 'purse')) gold += 5;
  gainGold(run, gold);
  if (hasRelic(run, 'flask')) run.hp = Math.min(run.maxHp, run.hp + 5);
  const pool = CARDS.filter((c) => !STARTER_DECK.includes(c.id) || c.rarity !== 'common');
  const cards = [];
  const seen = new Set();
  while (cards.length < 3) {
    const rarity = run.rng.weighted([['common', 55], ['uncommon', 33], ['rare', 12]]);
    const options = pool.filter((c) => c.rarity === rarity && !seen.has(c.id));
    if (!options.length) continue;
    const card = run.rng.pick(options);
    seen.add(card.id);
    cards.push(newCard(card.id));
  }
  let relic = null;
  if (combat.kind === 'elite') relic = grantRelic(run);
  return { gold, cards, relic };
}
export function grantRelic(run) {
  const missing = RELICS.filter((r) => !hasRelic(run, r.id));
  if (!missing.length) { gainGold(run, 40); return null; }
  const relic = run.rng.pick(missing);
  run.relics.push(relic.id);
  if (relic.id === 'heart') { run.maxHp += 8; run.hp = Math.min(run.maxHp, run.hp + 8); }
  if (relic.id === 'purse') gainGold(run, 30);
  return relic;
}

// ---- non-combat rooms ----------------------------------------------------
export function makeShop(run) {
  const pool = CARDS.filter((c) => c.rarity !== 'common' || !STARTER_DECK.includes(c.id));
  const cards = run.rng.shuffle(pool).slice(0, 4)
    .map((c) => ({ inst: newCard(c.id), price: RARITY_PRICE[c.rarity], sold: false }));
  const missing = RELICS.filter((r) => !hasRelic(run, r.id));
  const relic = missing.length ? run.rng.pick(missing) : null;
  return { cards, relic: relic ? { ...relic, sold: false } : null, removalUsed: false };
}
export function resolveEvent(run, event, choiceIndex) {
  const fx = [];
  if (event.id === 'shrine' && choiceIndex === 0) {
    run.gold -= 15;
    const relic = grantRelic(run);
    return relic ? `The shrine accepts. You gain ${relic.name}.` : 'The shrine returns 40 gold.';
  }
  if (event.id === 'tinker' && choiceIndex === 0) {
    const plain = run.deck.filter((c) => !c.upgraded);
    if (!plain.length) return 'Every card already gleams. The tinker shrugs.';
    const card = run.rng.pick(plain);
    card.upgraded = true;
    return `The tinker sharpens ${CARD_BY_ID[card.id].name} into ${CARD_BY_ID[card.id].name}+.`;
  }
  if (event.id === 'tinker' && choiceIndex === 1) {
    if (run.deck.length <= 5) return 'Too few cards to spare. The tinker waves you off.';
    const i = run.rng.int(0, run.deck.length - 1);
    const [gone] = run.deck.splice(i, 1);
    gainGold(run, 25);
    return `Your ${CARD_BY_ID[gone.id].name} goes into the scrap bin. +25 gold.`;
  }
  if (event.id === 'cache' && choiceIndex === 0) { gainGold(run, 40); return 'Inside: 40 gold, still warm.'; }
  if (event.id === 'cache' && choiceIndex === 1) {
    run.hp -= 6; gainGold(run, 70);
    return 'You grab 70 gold and a nasty burn. -6 HP.';
  }
  return 'You move on.';
}
export function enterNode(run, node) {
  run.col = node.col;
  run.nodeId = node.id;
  node.done = true;
  run.stats.rooms++;
  if (node.kind === 'treasure') {
    const gold = run.rng.int(50, 70);
    gainGold(run, gold);
    return { screen: 'treasure', gold };
  }
  if (node.kind === 'event') return { screen: 'event', event: run.rng.pick(EVENTS) };
  if (node.kind === 'shop') return { screen: 'shop', shop: makeShop(run) };
  if (node.kind === 'rest') return { screen: 'rest' };
  return { screen: 'combat', combat: startCombat(run, node.kind) };
}
