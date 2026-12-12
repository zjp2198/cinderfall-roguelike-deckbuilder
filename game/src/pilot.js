// A simple autopilot that plays by the real rules. It stages the ?shot=
// screenshot scenes (fixed seed, real game state) and drives the headless
// balance simulations. Priorities each turn: setup (powers, Strength,
// energy, draw) first, then a lethal attack, then block when the incoming
// damage beats current block, then the biggest attack, then anything left.
// The loop is capped: a 0-cost draw card can otherwise cycle through the
// reshuffle forever.
import { cardView, needsTarget } from './data.js';
import { playCard, endTurn, enterNode, availableNodes, combatRewards,
  resolveEvent } from './engine.js';

const weakest = (combat) =>
  combat.enemies.filter((e) => e.hp > 0).sort((a, b) => a.hp - b.hp)[0];
function incoming(combat) {
  let total = 0;
  for (const e of combat.enemies) {
    if (e.hp <= 0 || !e.intent?.dmg) continue;
    total += (e.intent.dmg + e.str) * (e.intent.hits || 1);
  }
  return total;
}
export function pilotTurn(run, combat) {
  let guard = 0;
  while (!combat.over && guard++ < 40) {
    const playable = combat.hand.filter((c) => cardView(c).cost <= combat.energy);
    if (!playable.length) break;
    const view = (c) => cardView(c);
    const setup = playable.find((c) => view(c).type === 'power' || view(c).str ||
      view(c).energy || (view(c).draw && !view(c).dmg));
    const target = weakest(combat);
    const lethal = target && playable.find((c) => view(c).dmg &&
      view(c).dmg * (view(c).hits || 1) + combat.player.str >= target.hp + target.block);
    const hurt = incoming(combat) > combat.player.block;
    const blockCard = playable.filter((c) => view(c).block && !view(c).dmg)
      .sort((a, b) => view(b).block - view(a).block)[0];
    const attack = playable.filter((c) => view(c).dmg)
      .sort((a, b) => view(b).dmg * (view(b).hits || 1) - view(a).dmg * (view(a).hits || 1))[0];
    const choice = setup || lethal || (hurt && blockCard) || attack || blockCard ||
      playable[0];
    const fx = playCard(run, combat, choice,
      needsTarget(view(choice)) && target ? target.uid : undefined);
    if (!fx) break; // cannot play it; do not spin
  }
  if (!combat.over) endTurn(run, combat);
}
export function pilotCombat(run, combat, maxTurns = 60) {
  let turns = 0;
  while (!combat.over && turns++ < maxTurns) pilotTurn(run, combat);
  return combat.over;
}
const RARITY_RANK = { rare: 3, uncommon: 2, common: 1 };
function bestReward(cards) {
  return cards.slice().sort((a, b) =>
    RARITY_RANK[cardView(b).rarity] - RARITY_RANK[cardView(a).rarity] ||
    (cardView(b).dmg || 0) - (cardView(a).dmg || 0))[0];
}
// Plays a whole run: rests when hurt, upgrades when healthy, takes the best
// reward card, buys what it can afford, and answers events sensibly.
export function pilotRun(run, hooks = {}) {
  let steps = 0;
  while (steps++ < 40) {
    const options = availableNodes(run);
    if (!options.length) return 'stuck';
    const hurt = run.hp < run.maxHp * 0.45;
    const node = (hurt && options.find((n) => n.kind === 'rest')) ||
      options.find((n) => n.kind === 'boss') ||
      options.find((n) => n.kind === 'treasure') ||
      options.find((n) => n.kind === 'elite' && run.hp > run.maxHp * 0.7) ||
      options.find((n) => n.kind === 'battle') || options[0];
    const entered = enterNode(run, node);
    hooks.onNode?.(node, entered);
    if (entered.screen === 'combat') {
      const result = pilotCombat(run, entered.combat);
      if (result !== 'victory') return result || 'timeout';
      if (node.kind === 'boss') return 'victory';
      const reward = combatRewards(run, entered.combat);
      if (reward.cards.length) run.deck.push(bestReward(reward.cards));
    } else if (entered.screen === 'rest') {
      const plain = run.deck.filter((c) => !c.upgraded);
      if (run.hp > run.maxHp * 0.55 && plain.length) {
        plain.sort((a, b) => (cardView(b).dmg || 0) - (cardView(a).dmg || 0))[0]
          .upgraded = true;
      } else {
        run.hp = Math.min(run.maxHp, run.hp + Math.floor(run.maxHp * 0.3));
      }
    } else if (entered.screen === 'shop') {
      const shop = entered.shop;
      if (shop.relic && run.gold >= shop.relic.price + 40) {
        run.gold -= shop.relic.price;
        run.relics.push(shop.relic.id);
        if (shop.relic.id === 'heart') {
          run.maxHp += 8;
          run.hp = Math.min(run.maxHp, run.hp + 8);
        }
        if (shop.relic.id === 'purse') run.gold += 30;
        shop.relic.sold = true;
      }
      const affordable = shop.cards.filter((s) => !s.sold && run.gold >= s.price)
        .sort((a, b) => RARITY_RANK[cardView(b.inst).rarity] -
          RARITY_RANK[cardView(a.inst).rarity]);
      if (affordable.length) {
        run.gold -= affordable[0].price;
        affordable[0].sold = true;
        run.deck.push(affordable[0].inst);
      }
    } else if (entered.screen === 'event') {
      const ev = entered.event;
      const choice = ev.id === 'shrine' ? (run.gold >= 15 ? 0 : 1)
        : ev.id === 'cache' ? (run.hp > 30 ? 1 : 0) : 0;
      resolveEvent(run, ev, choice);
    }
    if (run.hp <= 0) return 'defeat';
  }
  return 'timeout';
}
