// Canvas rendering for Cinderfall. Everything is drawn in code — parchment
// cards, ember-lit creatures, the branching map. Each frame rebuilds the
// hitbox list (`state.hits`) that input handling reads, so what you see is
// exactly what you can click.
import { cardView, cardText, RELIC_BY_ID } from './data.js';
import { intentText, availableNodes } from './engine.js';

export const W = 1280, H = 720;
const INK = '#2a1c12', PARCH = '#f3e2c2', GOLD = '#e8b34b', EMBER = '#ff7a33';
const TYPE_COLOR = { attack: '#b3402a', skill: '#2e6f6a', power: '#6b4fa1' };
const RARITY_EDGE = { common: '#8a6d4f', uncommon: '#3f7fbf', rare: '#e8b34b' };

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
function text(g, str, x, y, size, color, align = 'center', weight = '600') {
  g.fillStyle = color;
  g.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(str, x, y);
}
function wrap(g, str, x, y, maxW, size, color, lh = size * 1.25) {
  g.font = `500 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (g.measureText(line + word).width > maxW && line) {
      text(g, line.trim(), x, yy, size, color, 'center', '500');
      line = ''; yy += lh;
    }
    line += word + ' ';
  }
  if (line.trim()) text(g, line.trim(), x, yy, size, color, 'center', '500');
  return yy;
}
function hit(state, x, y, w, h, action, data) {
  state.hits.push({ x, y, w, h, action, data });
}
function button(g, state, x, y, w, h, label, action, data, opts = {}) {
  const hover = state.mouse.x >= x && state.mouse.x <= x + w &&
    state.mouse.y >= y && state.mouse.y <= y + h;
  rr(g, x, y, w, h, 10);
  g.fillStyle = opts.disabled ? '#4a3a2c' : hover ? '#8a4a22' : '#6e3a1c';
  g.fill();
  g.strokeStyle = opts.disabled ? '#6b5744' : GOLD;
  g.lineWidth = 2; g.stroke();
  text(g, label, x + w / 2, y + h / 2, opts.size || 20,
    opts.disabled ? '#9a8874' : '#ffe9c4');
  if (!opts.disabled) hit(state, x, y, w, h, action, data);
  return hover;
}

export function drawBackground(g, state) {
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#17100d');
  grad.addColorStop(0.55, '#241611');
  grad.addColorStop(1, '#120b08');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // distant furnace glow + silhouetted pillars
  const glow = g.createRadialGradient(640, 760, 60, 640, 760, 720);
  glow.addColorStop(0, 'rgba(255,110,40,0.35)');
  glow.addColorStop(1, 'rgba(255,110,40,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (const x of [40, 180, 1060, 1190]) g.fillRect(x, 0, 46, H);
  // rising embers (deterministic from time, no state to keep)
  for (let i = 0; i < 46; i++) {
    const speed = 14 + (i % 7) * 5;
    const x = (i * 173 + Math.sin(state.time / 900 + i) * 22) % W;
    const y = H - ((state.time / 1000 * speed + i * 97) % (H + 40));
    g.fillStyle = `rgba(255,${140 + (i % 5) * 18},60,${0.25 + (i % 4) * 0.13})`;
    g.beginPath();
    g.arc(x, y, 1.4 + (i % 3), 0, Math.PI * 2);
    g.fill();
  }
}

function drawTopBar(g, state) {
  const run = state.run;
  if (!run) return;
  rr(g, 0, 0, W, 46, 0);
  g.fillStyle = 'rgba(10,6,4,0.82)';
  g.fill();
  text(g, `❤ ${run.hp}/${run.maxHp}`, 90, 24, 21, '#ff9a8a', 'left');
  text(g, `◉ ${run.gold} gold`, 240, 24, 20, GOLD, 'left');
  text(g, `Floor ${Math.max(1, Math.min(9, run.col + 1))} of 9`, 420, 24, 20, '#e8d9bd', 'left');
  let x = 620;
  for (const id of run.relics) {
    const relic = RELIC_BY_ID[id];
    g.fillStyle = '#3a2a1a';
    g.beginPath(); g.arc(x, 23, 15, 0, Math.PI * 2); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 1.5; g.stroke();
    text(g, relic.name[0], x, 24, 15, GOLD);
    if (Math.abs(state.mouse.x - x) < 16 && state.mouse.y < 46) {
      rr(g, x - 90, 50, 220, 54, 8);
      g.fillStyle = 'rgba(20,12,8,0.95)'; g.fill();
      g.strokeStyle = GOLD; g.stroke();
      text(g, relic.name, x + 20, 66, 16, GOLD);
      wrap(g, relic.text, x + 20, 88, 200, 13, '#e8d9bd', 15);
    }
    x += 38;
  }
  button(g, state, 1060, 6, 96, 34, `Deck ${run.deck.length}`, 'deck', null, { size: 16 });
  button(g, state, 1166, 6, 96, 34, state.muted ? 'Unmute' : 'Mute', 'mute', null, { size: 16 });
}

export function drawCard(g, state, inst, x, y, w, h, opts = {}) {
  const view = cardView(inst);
  const lift = opts.lift || 0;
  y -= lift;
  g.save();
  if (opts.angle) { g.translate(x + w / 2, y + h); g.rotate(opts.angle); g.translate(-w / 2, -h); x = 0; y = 0; }
  g.shadowColor = 'rgba(0,0,0,0.55)';
  g.shadowBlur = opts.selected ? 22 : 10;
  g.shadowOffsetY = 5;
  rr(g, x, y, w, h, 12);
  g.fillStyle = PARCH;
  g.fill();
  g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.strokeStyle = opts.selected ? EMBER : RARITY_EDGE[view.rarity];
  g.lineWidth = opts.selected ? 4 : 2.5;
  g.stroke();
  // banner + cost orb
  rr(g, x + 6, y + 6, w - 12, 34, 8);
  g.fillStyle = TYPE_COLOR[view.type];
  g.fill();
  text(g, view.name, x + w / 2 + 10, y + 24, view.name.length > 12 ? 13 : w > 140 ? 17 : 14, '#fff3da');
  g.beginPath(); g.arc(x + 22, y + 23, 16, 0, Math.PI * 2);
  g.fillStyle = opts.affordable === false ? '#7a6a58' : '#d97b26';
  g.fill();
  g.strokeStyle = '#fff3da'; g.lineWidth = 2; g.stroke();
  text(g, String(view.cost), x + 22, y + 24, 19, '#fff');
  // art window: a little ember motif per type
  rr(g, x + 10, y + 48, w - 20, h * 0.34, 8);
  const art = g.createLinearGradient(x, y + 48, x, y + 48 + h * 0.34);
  art.addColorStop(0, '#3a2013'); art.addColorStop(1, '#170d08');
  g.fillStyle = art; g.fill();
  const cx = x + w / 2, cy = y + 48 + h * 0.17;
  if (view.type === 'attack') {
    g.strokeStyle = EMBER; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - 26, cy + 20); g.lineTo(cx + 24, cy - 22); g.stroke();
    g.strokeStyle = GOLD; g.lineWidth = 3;
    g.beginPath(); g.moveTo(cx - 30, cy - 6); g.lineTo(cx + 6, cy + 24); g.stroke();
  } else if (view.type === 'skill') {
    g.fillStyle = '#7fc4bb';
    g.beginPath();
    g.moveTo(cx, cy - 26); g.lineTo(cx + 24, cy - 14); g.lineTo(cx + 24, cy + 8);
    g.quadraticCurveTo(cx + 24, cy + 26, cx, cy + 32);
    g.quadraticCurveTo(cx - 24, cy + 26, cx - 24, cy + 8);
    g.lineTo(cx - 24, cy - 14); g.closePath(); g.fill();
  } else {
    g.fillStyle = '#b79ae0';
    g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e6d9ff';
    g.beginPath(); g.arc(cx - 6, cy - 7, 8, 0, Math.PI * 2); g.fill();
  }
  text(g, view.type.toUpperCase(), cx, y + 56 + h * 0.34, 12, '#7a5c3e');
  let ly = y + 78 + h * 0.34;
  for (const line of cardText(view)) {
    ly = wrap(g, line, cx, ly, w - 18, w > 140 ? 15 : 13, INK, 18) + 18;
  }
  if (opts.price !== undefined)
    text(g, `◉ ${opts.price}`, cx, y + h - 16, 18, opts.affordable === false ? '#a33' : '#8a5a10');
  g.restore();
  return { x, y: y, w, h };
}

function drawCreature(g, enemy, x, y, scale, time) {
  const bob = Math.sin(time / 480 + enemy.uid) * 4;
  y += bob;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.fillStyle = 'rgba(0,0,0,0.4)';
  g.beginPath(); g.ellipse(0, 78, 58, 13, 0, 0, Math.PI * 2); g.fill();
  if (enemy.boss) {
    // the Hollow Furnace: an iron arch with a burning mouth
    g.fillStyle = '#3d2c22';
    rr(g, -95, -130, 190, 215, 26); g.fill();
    g.strokeStyle = '#191008'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#241811';
    rr(g, -70, -105, 140, 60, 14); g.fill();
    const mouth = g.createRadialGradient(0, 30, 8, 0, 30, 78);
    mouth.addColorStop(0, '#ffd98a'); mouth.addColorStop(0.5, '#ff7a33');
    mouth.addColorStop(1, '#7a2408');
    g.fillStyle = mouth;
    g.beginPath(); g.ellipse(0, 32, 62, 48, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2a1408';
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(i * 24 - 8, -8); g.lineTo(i * 24 + 8, -8); g.lineTo(i * 24, 14);
      g.closePath(); g.fill();
    }
    g.fillStyle = '#ffb35c';
    g.beginPath(); g.arc(-38, -76, 9, 0, Math.PI * 2); g.arc(38, -76, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1c0f06';
    g.beginPath(); g.arc(-38, -76, 4, 0, Math.PI * 2); g.arc(38, -76, 4, 0, Math.PI * 2); g.fill();
  } else {
    const body = `hsl(${enemy.hue} 42% 34%)`;
    const dark = `hsl(${enemy.hue} 45% 22%)`;
    // horns / ears
    g.fillStyle = dark;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * 34, -52); g.lineTo(s * 58, -92); g.lineTo(s * 14, -66);
      g.closePath(); g.fill();
    }
    // body
    const grad = g.createRadialGradient(-16, -30, 12, 0, 0, 86);
    grad.addColorStop(0, `hsl(${enemy.hue} 55% 48%)`);
    grad.addColorStop(1, body);
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(0, 4, 56, 68, 0, 0, Math.PI * 2); g.fill();
    // belly glow
    g.fillStyle = 'rgba(255,140,60,0.5)';
    g.beginPath(); g.ellipse(0, 34, 26, 30, 0, 0, Math.PI * 2); g.fill();
    // arms
    g.strokeStyle = dark; g.lineWidth = 13; g.lineCap = 'round';
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(s * 48, 6);
      g.quadraticCurveTo(s * 76, 26, s * 68, 52); g.stroke();
    }
    // eyes + maw
    g.fillStyle = '#ffd98a';
    g.beginPath(); g.arc(-19, -28, 8, 0, Math.PI * 2); g.arc(19, -28, 8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#160b04';
    g.beginPath(); g.arc(-19, -28, 3.6, 0, Math.PI * 2); g.arc(19, -28, 3.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#160b04'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, -2, 20, 0.25, Math.PI - 0.25); g.stroke();
    g.fillStyle = '#f3e2c2';
    for (const tx of [-13, 0, 13]) {
      g.beginPath(); g.moveTo(tx - 4, 12); g.lineTo(tx + 4, 12); g.lineTo(tx, 22);
      g.closePath(); g.fill();
    }
    if (enemy.elite) {
      g.strokeStyle = GOLD; g.lineWidth = 4;
      g.beginPath(); g.arc(0, -58, 26, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    }
  }
  g.restore();
}
function hpBar(g, x, y, w, hp, maxHp, block) {
  rr(g, x - w / 2, y, w, 16, 7);
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fill();
  const frac = Math.max(0, hp / maxHp);
  if (frac > 0) {
    rr(g, x - w / 2 + 2, y + 2, (w - 4) * frac, 12, 5);
    g.fillStyle = frac > 0.35 ? '#c33d2a' : '#ff5a3c'; g.fill();
  }
  text(g, `${hp}/${maxHp}`, x, y + 9, 13, '#fff');
  if (block > 0) {
    g.fillStyle = '#5b8fd6';
    g.beginPath(); g.arc(x - w / 2 - 14, y + 8, 13, 0, Math.PI * 2); g.fill();
    text(g, String(block), x - w / 2 - 14, y + 9, 13, '#fff');
  }
}
function statusLine(g, who, x, y) {
  const parts = [];
  if (who.str) parts.push(`Str ${who.str}`);
  if (who.weak) parts.push(`Weak ${who.weak}`);
  if (who.vuln) parts.push(`Vuln ${who.vuln}`);
  if (who.burn) parts.push(`Burn ${who.burn}`);
  if (who.thorns) parts.push(`Thorns ${who.thorns}`);
  if (parts.length) text(g, parts.join('  '), x, y, 14, '#f0c98a');
}

function drawCombat(g, state) {
  const { run, combat } = state;
  const alive = combat.enemies.filter((e) => e.hp > 0);
  const spread = alive.length === 1 ? [640] :
    alive.length === 2 ? [500, 790] : [390, 645, 900];
  alive.forEach((enemy, i) => {
    const x = spread[i] ?? 640, y = enemy.boss ? 268 : 238;
    const scale = enemy.boss ? 1.12 : enemy.elite ? 1.05 : 0.92;
    const hovered = state.mouse.x > x - 85 && state.mouse.x < x + 85 &&
      state.mouse.y > y - 110 && state.mouse.y < y + 95;
    if (state.selectedUid && hovered) {
      g.strokeStyle = EMBER; g.lineWidth = 3;
      g.beginPath(); g.ellipse(x, y + 6, 92, 104, 0, 0, Math.PI * 2); g.stroke();
    }
    drawCreature(g, enemy, x, y, scale, state.time);
    // intent bubble
    const label = intentText(enemy);
    g.font = '600 16px Georgia, serif';
    const bw = g.measureText(label).width + 30;
    rr(g, x - bw / 2, y - 168, bw, 34, 16);
    g.fillStyle = 'rgba(24,14,9,0.92)'; g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 1.6; g.stroke();
    text(g, label, x, y - 150, 16, '#ffe9c4');
    text(g, enemy.name, x, y + 102, 17, '#f3e2c2');
    hpBar(g, x, y + 114, 150, enemy.hp, enemy.maxHp, enemy.block);
    statusLine(g, enemy, x, y + 146);
    hit(state, x - 88, y - 112, 176, 215, 'enemy', enemy.uid);
  });
  // the warden, bottom left
  const px = 150, py = 468;
  g.save();
  g.translate(px, py);
  g.fillStyle = 'rgba(0,0,0,0.4)';
  g.beginPath(); g.ellipse(0, 96, 54, 12, 0, 0, Math.PI * 2); g.fill();
  const cloak = g.createLinearGradient(0, -90, 0, 100);
  cloak.addColorStop(0, '#7a3b22'); cloak.addColorStop(1, '#3c1d10');
  g.fillStyle = cloak;
  g.beginPath();
  g.moveTo(0, -92); g.quadraticCurveTo(52, -60, 46, 96);
  g.lineTo(-46, 96); g.quadraticCurveTo(-52, -60, 0, -92);
  g.fill();
  g.fillStyle = '#e8b98a';
  g.beginPath(); g.arc(0, -58, 24, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2a1c12';
  g.beginPath(); g.arc(0, -72, 25, Math.PI, Math.PI * 2); g.fill();
  g.fillStyle = '#1c0f06';
  g.beginPath(); g.arc(-8, -56, 3, 0, Math.PI * 2); g.arc(8, -56, 3, 0, Math.PI * 2); g.fill();
  // lantern staff
  g.strokeStyle = '#5a3a20'; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(44, 90); g.lineTo(58, -64); g.stroke();
  const lamp = g.createRadialGradient(58, -78, 2, 58, -78, 34);
  lamp.addColorStop(0, 'rgba(255,210,130,0.95)');
  lamp.addColorStop(1, 'rgba(255,140,50,0)');
  g.fillStyle = lamp;
  g.beginPath(); g.arc(58, -78, 34, 0, Math.PI * 2); g.fill();
  g.restore();
  text(g, 'Asha, Spark-Warden', px, py + 116, 16, '#f3e2c2');
  hpBar(g, px, py + 126, 150, run.hp, run.maxHp, combat.player.block);
  statusLine(g, combat.player, px, py + 158);
  if (combat.powers.length)
    text(g, combat.powers.map((p) => p.name).join(' · '), px, py - 122, 14, '#c9aef0');
  // energy orb
  g.beginPath(); g.arc(66, 652, 34, 0, Math.PI * 2);
  const orb = g.createRadialGradient(56, 640, 6, 66, 652, 36);
  orb.addColorStop(0, '#ffd98a'); orb.addColorStop(1, '#c85a18');
  g.fillStyle = orb; g.fill();
  g.strokeStyle = '#ffe9c4'; g.lineWidth = 2.5; g.stroke();
  text(g, `${combat.energy}/3`, 66, 653, 22, '#fff7e8');
  text(g, 'ENERGY', 66, 700, 11, '#e8d9bd');
  // piles
  text(g, `Draw ${combat.drawPile.length}`, 300, 692, 16, '#e8d9bd');
  text(g, `Discard ${combat.discard.length}`, 1020, 692, 16, '#e8d9bd');
  if (combat.log.length)
    text(g, combat.log[combat.log.length - 1], 640, 70, 16, 'rgba(243,226,194,0.85)');
  button(g, state, 1096, 548, 150, 54, 'End Turn', 'endTurn', null, { size: 21 });
  // fanned hand
  const hand = combat.hand;
  const cardW = 152, cardH = 212;
  const totalW = Math.min(760, hand.length * 118);
  hand.forEach((inst, i) => {
    const t = hand.length === 1 ? 0.5 : i / (hand.length - 1);
    const x = 640 - totalW / 2 + t * totalW - cardW / 2;
    const angle = (t - 0.5) * 0.16;
    const y = 512 + Math.abs(t - 0.5) * 26;
    const selected = state.selectedUid === inst.uid;
    const hover = state.mouse.x >= x && state.mouse.x <= x + cardW &&
      state.mouse.y >= y - 30 && state.mouse.y <= y + cardH;
    const view = cardView(inst);
    drawCard(g, state, inst, x, y, cardW, cardH, {
      angle, selected, lift: selected ? 46 : hover ? 26 : 0,
      affordable: view.cost <= combat.energy,
    });
    hit(state, x, y - (selected ? 46 : 0), cardW, cardH, 'card', inst.uid);
  });
  if (state.selectedUid)
    text(g, 'Choose a target — click the card again to cancel', 640, 478, 17, GOLD);
}

const NODE_GLYPH = { battle: '⚔', elite: '♛', rest: '△', shop: '$', event: '?', treasure: '◆', boss: '★' };
const NODE_NAME = { battle: 'Battle', elite: 'Elite', rest: 'Rest', shop: 'Shop', event: 'Event', treasure: 'Treasure', boss: 'Boss' };
export const nodePos = (node) => ({
  x: 150 + node.col * 122,
  y: node.col === 8 ? 368 : node.col === 0 ? 238 + node.row * 130 : 168 + node.row * 132,
});
function drawMap(g, state) {
  const run = state.run;
  text(g, 'The Cinderdeep', 640, 92, 36, '#ffe9c4');
  text(g, run.nodeId === null ? 'Choose your first room' : 'Choose the next room',
    640, 128, 18, '#cbb894');
  const available = new Set(availableNodes(run).map((n) => n.id));
  g.lineWidth = 3;
  for (const col of run.map) for (const node of col) {
    const a = nodePos(node);
    for (const nextId of node.next) {
      const b = nodePos(run.map.flat().find((n) => n.id === nextId));
      g.strokeStyle = node.done && available.has(nextId) ? 'rgba(232,179,75,0.85)' : 'rgba(160,120,80,0.35)';
      g.beginPath(); g.moveTo(a.x, a.y);
      g.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2, b.x, b.y); g.stroke();
    }
  }
  for (const col of run.map) for (const node of col) {
    const { x, y } = nodePos(node);
    const isAvail = available.has(node.id);
    const r = node.kind === 'boss' ? 34 : 27;
    if (isAvail) {
      const pulse = 6 + Math.sin(state.time / 260) * 3;
      g.strokeStyle = 'rgba(232,179,75,0.75)'; g.lineWidth = 3;
      g.beginPath(); g.arc(x, y, r + pulse, 0, Math.PI * 2); g.stroke();
    }
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = node.done ? '#5a4630' : node.kind === 'boss' ? '#7a2408' :
      node.kind === 'elite' ? '#5e2a4a' : '#33241a';
    g.fill();
    g.strokeStyle = node.id === run.nodeId ? EMBER : isAvail ? GOLD : '#8a6d4f';
    g.lineWidth = node.id === run.nodeId ? 4 : 2; g.stroke();
    text(g, NODE_GLYPH[node.kind], x, y + 1, node.kind === 'boss' ? 30 : 22,
      node.done ? '#b39b78' : '#ffe9c4');
    if (isAvail) hit(state, x - r - 6, y - r - 6, (r + 6) * 2, (r + 6) * 2, 'node', node.id);
  }
  const legend = Object.keys(NODE_GLYPH).map((k) => `${NODE_GLYPH[k]} ${NODE_NAME[k]}`).join('    ');
  text(g, legend, 640, 668, 17, '#cbb894');
}

function drawTitle(g, state) {
  text(g, 'CINDERFALL', 640, 190, 92, '#ffe9c4', 'center', '700');
  text(g, 'A roguelike deckbuilder of the Cinderdeep', 640, 252, 24, GOLD);
  wrap(g, 'You are Asha, the last Spark-Warden. Descend nine floors, ' +
    'build a deck from the embers, and rekindle the Hollow Furnace — or go cold trying.',
    640, 312, 760, 20, '#e8d9bd', 28);
  button(g, state, 490, 420, 300, 64, 'Begin the Descent', 'begin', null, { size: 24 });
  text(g, 'Click a card, then a target · 1–9 select · Space ends turn · D deck · M mute',
    640, 540, 17, '#cbb894');
  text(g, `Seed ${state.seed} — add ?seed=N to the address for a different deep`, 640, 574, 15, '#9a8874');
}
function drawReward(g, state) {
  const { reward } = state;
  text(g, 'Victory!', 640, 110, 46, '#ffe9c4');
  text(g, `Spoils: ${reward.gold} gold${reward.relic ? ` · Relic: ${reward.relic.name}` : ''}`,
    640, 158, 21, GOLD);
  text(g, 'Choose a card to add to your deck', 640, 196, 19, '#e8d9bd');
  reward.cards.forEach((inst, i) => {
    const x = 640 + (i - 1) * 250 - 95;
    const hover = state.mouse.x >= x && state.mouse.x <= x + 190 &&
      state.mouse.y >= 232 && state.mouse.y <= 232 + 266;
    drawCard(g, state, inst, x, 232, 190, 266, { lift: hover ? 14 : 0 });
    hit(state, x, 218, 190, 280, 'rewardCard', i);
  });
  button(g, state, 540, 556, 200, 52, 'Skip', 'rewardSkip', null);
}
function drawRest(g, state) {
  text(g, 'Rest Site', 640, 140, 44, '#ffe9c4');
  wrap(g, 'A banked fire, a moment of quiet. The deep waits below.', 640, 196, 700, 20, '#e8d9bd');
  const heal = Math.floor(state.run.maxHp * 0.3);
  button(g, state, 360, 300, 260, 70, `Rest — heal ${heal}`, 'restHeal', null, { size: 22 });
  button(g, state, 660, 300, 260, 70, 'Upgrade a card', 'restUpgrade', null, { size: 22 });
}
function drawUpgradeGrid(g, state) {
  text(g, 'Choose a card to upgrade', 640, 96, 34, '#ffe9c4');
  drawDeckGrid(g, state, 'upgradeCard', (inst) => !inst.upgraded);
  button(g, state, 540, 640, 200, 48, 'Back', 'upgradeBack', null);
}
function drawDeckGrid(g, state, action, enabled) {
  const deck = state.run.deck;
  const perRow = 7, cw = 158, ch = 196;
  deck.forEach((inst, i) => {
    const x = 640 - (perRow * cw) / 2 + (i % perRow) * cw + 6;
    const y = 130 + Math.floor(i / perRow) * (ch + 14);
    const ok = !enabled || enabled(inst);
    g.save();
    if (!ok) g.globalAlpha = 0.45;
    drawCard(g, state, inst, x, y, cw - 12, ch, {});
    g.restore();
    if (ok && action) hit(state, x, y, cw - 12, ch, action, inst.uid);
  });
}
function drawShop(g, state) {
  const { run, shop } = state;
  text(g, 'The Ember Merchant', 640, 96, 40, '#ffe9c4');
  text(g, `"Warm yourself. Spend a little."  —  You carry ${run.gold} gold`, 640, 138, 18, '#e8d9bd');
  shop.cards.forEach((slot, i) => {
    const x = 170 + i * 205;
    if (slot.sold) { text(g, 'SOLD', x + 85, 330, 24, '#9a8874'); return; }
    drawCard(g, state, slot.inst, x, 190, 170, 238,
      { price: slot.price, affordable: run.gold >= slot.price });
    hit(state, x, 190, 170, 238, 'shopCard', i);
  });
  if (shop.relic && !shop.relic.sold) {
    rr(g, 170, 468, 430, 92, 12);
    g.fillStyle = 'rgba(30,19,12,0.9)'; g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
    text(g, `Relic: ${shop.relic.name}`, 385, 496, 21, GOLD);
    text(g, `${shop.relic.text}   ◉ ${shop.relic.price}`, 385, 530, 17,
      run.gold >= shop.relic.price ? '#e8d9bd' : '#c66');
    hit(state, 170, 468, 430, 92, 'shopRelic', null);
  } else text(g, 'Relic shelf: empty', 385, 514, 18, '#9a8874');
  button(g, state, 640, 468, 300, 92,
    shop.removalUsed ? 'Removal used' : 'Remove a card — 50 gold',
    'shopRemove', null, { size: 19, disabled: shop.removalUsed || run.gold < 50 });
  button(g, state, 980, 468, 170, 92, 'Leave', 'shopLeave', null, { size: 22 });
  if (state.message) text(g, state.message, 640, 616, 18, GOLD);
}
function drawEvent(g, state) {
  const { event } = state;
  text(g, event.title, 640, 150, 42, '#ffe9c4');
  wrap(g, event.body, 640, 226, 820, 21, '#e8d9bd', 30);
  if (state.eventResult) {
    wrap(g, state.eventResult, 640, 340, 820, 22, GOLD, 30);
    button(g, state, 520, 440, 240, 58, 'Continue', 'eventContinue', null, { size: 22 });
    return;
  }
  event.choices.forEach((choice, i) => {
    const disabled = choice.need && !choice.need(state.run);
    button(g, state, 390, 320 + i * 86, 500, 66,
      `${choice.label} — ${choice.hint}`, 'eventChoice', i,
      { size: 19, disabled });
  });
}
function drawTreasure(g, state) {
  text(g, 'Treasure!', 640, 220, 48, '#ffe9c4');
  text(g, `A cache of ${state.treasureGold} gold, yours for the taking.`, 640, 292, 23, GOLD);
  button(g, state, 520, 380, 240, 58, 'Continue', 'treasureContinue', null, { size: 22 });
}
function drawEnd(g, state, won) {
  const s = state.run.stats;
  text(g, won ? 'The Furnace Rekindles' : 'The Deep Goes Cold', 640, 170, 56,
    won ? '#ffe9c4' : '#c9b8a8');
  wrap(g, won
    ? 'Fire takes the Hollow Furnace once more. Asha climbs toward a dawn she made herself.'
    : 'Asha\'s lantern gutters out on the cold stone. The deep keeps its dark — this time.',
    640, 238, 820, 21, '#e8d9bd', 30);
  const rows = [
    ['Rooms cleared', s.rooms], ['Enemies slain', s.kills],
    ['Cards played', s.cardsPlayed], ['Turns taken', s.turns],
    ['Gold earned', s.goldEarned], ['Final deck size', state.run.deck.length],
    ['Relics held', state.run.relics.length],
  ];
  rows.forEach(([label, value], i) => {
    text(g, label, 520, 330 + i * 36, 20, '#cbb894', 'right');
    text(g, String(value), 560, 330 + i * 36, 20, '#ffe9c4', 'left');
  });
  button(g, state, 490, 612, 300, 56, 'Descend Again', 'again', null, { size: 22 });
}
function drawDeckOverlay(g, state) {
  g.fillStyle = 'rgba(8,5,3,0.88)';
  g.fillRect(0, 0, W, H);
  text(g, `Your Deck (${state.run.deck.length})`, 640, 84, 34, '#ffe9c4');
  drawDeckGrid(g, state, null, null);
  button(g, state, 540, 640, 200, 48, 'Close (D)', 'deck', null);
}

export function draw(g, state) {
  state.hits = [];
  g.save();
  if (state.shake > 0) {
    const m = state.shake;
    g.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  drawBackground(g, state);
  if (state.screen !== 'title') drawTopBar(g, state);
  switch (state.screen) {
    case 'title': drawTitle(g, state); break;
    case 'map': drawMap(g, state); break;
    case 'combat': drawCombat(g, state); break;
    case 'reward': drawReward(g, state); break;
    case 'rest': drawRest(g, state); break;
    case 'upgrade': drawUpgradeGrid(g, state); break;
    case 'shop': drawShop(g, state); break;
    case 'event': drawEvent(g, state); break;
    case 'treasure': drawTreasure(g, state); break;
    case 'victory': drawEnd(g, state, true); break;
    case 'defeat': drawEnd(g, state, false); break;
  }
  // floating combat numbers
  const now = state.time;
  state.floaters = state.floaters.filter((f) => now - f.born < 1100);
  for (const f of state.floaters) {
    const age = (now - f.born) / 1100;
    g.globalAlpha = 1 - age;
    text(g, f.text, f.x, f.y - age * 64, 30, f.color, 'center', '700');
    g.globalAlpha = 1;
  }
  if (state.deckOpen && state.screen !== 'title') drawDeckOverlay(g, state);
  g.restore();
}
