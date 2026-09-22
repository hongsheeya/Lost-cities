"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/game/ai.ts
var ai_exports = {};
__export(ai_exports, {
  chooseAction: () => chooseAction2
});
module.exports = __toCommonJS(ai_exports);

// src/game/engine.ts
var COLORS = ["red", "blue", "green", "yellow", "white"];
var labels = { red: "\uD654\uC0B0", blue: "\uD574\uC800", green: "\uBC00\uB9BC", yellow: "\uC0AC\uB9C9", white: "\uC124\uC0B0" };
var piles = () => Object.fromEntries(COLORS.map((c) => [c, []]));
function createDeck() {
  return COLORS.flatMap((color) => Array.from({ length: 12 }, (_, i) => ({ id: `${color}-${i}`, color, value: i < 3 ? 0 : i - 1 })));
}
function random() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
}
function shuffle(cards, rng = random) {
  const a = [...cards];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function calculateExpeditionScore(cards) {
  if (!cards.length) return 0;
  return (cards.reduce((s, c) => s + c.value, 0) - 20) * (1 + cards.filter((c) => c.value === 0).length) + (cards.length >= 8 ? 20 : 0);
}
function canPlay(cards, card, color = card.color) {
  if (card.color !== color || cards.some((c) => c.color !== color)) return false;
  const last = cards.at(-1)?.value ?? 0;
  return card.value === 0 ? last === 0 && cards.length < 3 : card.value > last;
}
function deal(g, rng = random) {
  const deck = shuffle(createDeck(), rng);
  g.players = [{ hand: deck.splice(0, 8), expeditions: piles() }, { hand: deck.splice(0, 8), expeditions: piles() }];
  g.deck = deck;
  g.discards = piles();
  g.turn = (g.round - 1) % 2;
  g.phase = "play";
  g.forbidden = null;
  g.discarded = [[], []];
  g.events = [];
  g.log = [`\uB77C\uC6B4\uB4DC ${g.round} \xB7 \uD0D0\uD5D8\uC744 \uC2DC\uC791\uD569\uB2C8\uB2E4.`];
  return g;
}
function fail(message) {
  throw new Error(message);
}
function applyAction(state, actor, action) {
  const g = structuredClone(state);
  if (actor !== 0 && actor !== 1) fail("\uD50C\uB808\uC774\uC5B4\uB97C \uD655\uC778\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.");
  if (action.type === "next") {
    if (g.phase !== "result") fail("\uB77C\uC6B4\uB4DC\uAC00 \uB05D\uB09C \uD6C4\uC5D0 \uC9C4\uD589\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.");
    g.round++;
    g.revision++;
    return deal(g);
  }
  if (g.phase === "result" || g.phase === "finished") fail("\uC774\uBBF8 \uC885\uB8CC\uB41C \uB77C\uC6B4\uB4DC\uC785\uB2C8\uB2E4.");
  if (g.turn !== actor) fail("\uC0C1\uB300\uBC29\uC758 \uD134\uC785\uB2C8\uB2E4.");
  const p = g.players[actor];
  if (action.type === "play" || action.type === "discard") {
    if (g.phase !== "play") fail("\uCE74\uB4DC\uB97C \uBA3C\uC800 \uD55C \uC7A5 \uAC00\uC838\uC624\uC138\uC694.");
    const index = p.hand.findIndex((c) => c.id === action.cardId);
    if (index < 0) fail("\uC190\uD328\uC5D0 \uC5C6\uB294 \uCE74\uB4DC\uC785\uB2C8\uB2E4.");
    const card = p.hand[index];
    if (action.type === "play") {
      if (!canPlay(p.expeditions[card.color], card, action.color ?? card.color)) fail(`${labels[card.color]} \uD0D0\uD5D8\uB300\uC5D0\uB294 \uB9C8\uC9C0\uB9C9 \uC22B\uC790\uBCF4\uB2E4 \uB192\uC740 \uCE74\uB4DC\uB9CC \uB193\uC744 \uC218 \uC788\uC2B5\uB2C8\uB2E4. \uD22C\uC790\uB294 \uC22B\uC790\uBCF4\uB2E4 \uBA3C\uC800 \uB193\uC73C\uC138\uC694.`);
      p.expeditions[card.color].push(card);
    } else {
      g.discards[card.color].push(card);
      g.forbidden = card.color;
      g.discarded[actor].push(card);
    }
    g.events = [...g.events ?? [], { revision: g.revision + 1, actor, type: action.type, color: card.color, card }].slice(-8);
    p.hand.splice(index, 1);
    g.phase = "draw";
    g.log.unshift(`\uD50C\uB808\uC774\uC5B4 ${actor + 1} \xB7 ${labels[card.color]} ${card.value || "\uD22C\uC790"} ${action.type === "play" ? "\uD0D0\uD5D8" : "\uBC84\uB9BC"}`);
  } else if (action.type === "draw") {
    if (g.phase !== "draw") fail("\uBA3C\uC800 \uCE74\uB4DC\uB97C \uD0D0\uD5D8\uB300\uC5D0 \uB193\uAC70\uB098 \uBC84\uB9AC\uC138\uC694.");
    if (action.source !== "deck" && !COLORS.includes(action.source)) fail("\uC798\uBABB\uB41C \uB4DC\uB85C\uC6B0 \uC704\uCE58\uC785\uB2C8\uB2E4.");
    if (action.source === g.forbidden) fail("\uBC29\uAE08 \uBC84\uB9B0 \uCE74\uB4DC\uB294 \uAC00\uC838\uC62C \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.");
    const source = action.source === "deck" ? g.deck : g.discards[action.source];
    const card = source.pop();
    if (!card) fail("\uAC00\uC838\uC62C \uCE74\uB4DC\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.");
    p.hand.push(card);
    g.events = [...g.events ?? [], { revision: g.revision + 1, actor, type: "draw", source: action.source, ...action.source === "deck" ? {} : { color: card.color, card } }].slice(-8);
    g.forbidden = null;
    g.turn = 1 - g.turn;
    g.phase = "play";
    if (!g.deck.length) {
      const scores = g.players.map((p2) => Object.fromEntries(COLORS.map((c) => [c, calculateExpeditionScore(p2.expeditions[c])])));
      g.results.push({ scores, totals: scores.map((s) => Object.values(s).reduce((a, b) => a + b, 0)) });
      g.phase = g.round === 3 ? "finished" : "result";
    }
  } else fail("\uC798\uBABB\uB41C \uD589\uB3D9\uC785\uB2C8\uB2E4.");
  g.log = g.log.slice(0, 6);
  g.revision++;
  return g;
}
function viewFor(g, me) {
  const { deck, players, ...publicState } = g;
  return { ...publicState, me, deckCount: deck.length, players: players.map((p, i) => ({ hand: i === me ? p.hand : [], handCount: p.hand.length, expeditions: p.expeditions })) };
}

// src/game/easy.ts
function chooseAction(v, level, rng = random) {
  const self = v.players[v.me];
  const opponent = v.players[1 - v.me];
  const turnsLeft = Math.max(1, Math.ceil(v.deckCount / 2));
  const visible = new Set([
    ...self.hand,
    ...Object.values(v.discards).flat(),
    ...v.players.flatMap((p) => Object.values(p.expeditions).flat())
  ].map((c) => c.id));
  const unseen = createDeck().filter((c) => !visible.has(c.id));
  const legal = (c) => canPlay(self.expeditions[c.color], c);
  function outlook(color, extra) {
    const expedition = self.expeditions[color];
    const last = expedition.at(-1)?.value ?? 0;
    const held = [...self.hand, ...extra ? [extra] : []].filter((c) => c.color === color && c.value > last).sort((a, b) => a.value - b.value);
    const affordable = held.slice(Math.max(0, held.length - turnsLeft));
    const knownSum = expedition.reduce((n, c) => n + c.value, 0) + affordable.reduce((n, c) => n + c.value, 0);
    const available = unseen.filter((c) => c.color === color && c.value > last && c.id !== extra?.id);
    const acquisition = Math.min(0.24, Math.max(0, turnsLeft - held.length) / Math.max(1, unseen.length));
    const future = available.reduce((n, c) => n + c.value, 0) * acquisition;
    return { expedition, held, projected: knownSum + future, knownSum };
  }
  function keepValue(c) {
    if (!legal(c)) return 0;
    const plan = outlook(c.color, self.hand.some((x) => x.id === c.id) ? void 0 : c);
    const invested = 1 + plan.expedition.filter((x) => !x.value).length;
    if (!c.value) return plan.projected > 25 && plan.knownSum >= 18 && turnsLeft > plan.held.length ? Math.min(14, (plan.projected - 20) * 0.7) : 1;
    if (plan.expedition.length) return 5 + c.value * invested;
    return plan.projected >= 20 ? 3 + c.value * 0.8 : c.value * 0.2;
  }
  if (v.phase === "draw") {
    if (level !== "Easy") {
      const picks = Object.entries(v.discards).filter(([color, cards]) => color !== v.forbidden && cards.length).map(([color, cards]) => ({ color, value: keepValue(cards.at(-1)) })).sort((a, b) => b.value - a.value);
      if (picks[0]?.value > 6 && rng() > 0.12) return { type: "draw", source: picks[0].color };
    }
    return { type: "draw", source: "deck" };
  }
  if (level === "Easy") {
    const playable = self.hand.filter(legal);
    if (playable.length && rng() < 0.8) {
      const card2 = playable.sort((a, b) => a.value - b.value)[Math.floor(rng() * Math.min(3, playable.length))];
      return { type: "play", cardId: card2.id };
    }
    const card = [...self.hand].sort((a, b) => keepValue(a) - keepValue(b))[0];
    return { type: "discard", cardId: card.id };
  }
  const candidates = [];
  for (const card of self.hand) {
    const plan = outlook(card.color);
    if (legal(card)) {
      const multiplier = 1 + plan.expedition.filter((c) => !c.value).length;
      const skipped = self.hand.filter((c) => c.id !== card.id && c.color === card.color && legal(c) && c.value < card.value);
      const haveTime = turnsLeft > plan.held.length;
      let score;
      if (!card.value) {
        score = plan.projected >= 25 && plan.knownSum >= 18 && haveTime ? 13 + (plan.projected - 20) * 0.45 : -18;
      } else if (plan.expedition.length) {
        score = 10 + card.value * multiplier * (haveTime ? 0.35 : 1.2);
      } else {
        score = (plan.projected - 22) * 1.4 + 2;
        if (plan.held.length < 2 && plan.knownSum < 20) score -= 7;
      }
      score -= skipped.reduce((n, c) => n + (c.value || 8) + 4, 0) * (haveTime ? 1.4 : 0.15);
      if (level === "Hard") {
        if (plan.expedition.length + plan.held.length >= 8) score += 5;
        if (!plan.expedition.length && turnsLeft < plan.held.length + 1) score -= 8;
      }
      candidates.push({ action: { type: "play", cardId: card.id }, score });
    }
    let discardScore = 1 - keepValue(card);
    if (level === "Hard" && canPlay(opponent.expeditions[card.color], card)) {
      discardScore -= opponent.expeditions[card.color].length ? card.value * 1.3 + 4 : 1;
    }
    candidates.push({ action: { type: "discard", cardId: card.id }, score: discardScore });
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].action;
}

// src/game/planner.ts
var DEFAULT_WEIGHTS = { future: 0.72, risk: 0.65, denial: 0.75, tempo: 1.2, drawThreshold: 1.1 };
var sum = (cards) => cards.reduce((n, c) => n + c.value, 0);
function unseenCards(v) {
  const seen = new Set([...v.players[v.me].hand, ...Object.values(v.discards).flat(), ...v.players.flatMap((p) => Object.values(p.expeditions).flat())].map((c) => c.id));
  return createDeck().filter((c) => !seen.has(c.id));
}
function turnBudget(v) {
  return Math.max(0, v.phase === "draw" ? Math.floor(v.deckCount / 2) : Math.ceil(v.deckCount / 2));
}
function planHand(v, budget = turnBudget(v), weights = DEFAULT_WEIGHTS, unknown = unseenCards(v)) {
  const player = v.players[v.me], enemy = v.players[1 - v.me];
  const limit = Math.min(32, Math.max(0, budget));
  let dp = Array(limit + 1).fill(null);
  dp[0] = { value: 0, cards: [], colors: [], turns: 0 };
  for (const color of COLORS) {
    const ex = player.expeditions[color], last = ex.at(-1)?.value ?? 0;
    const hand = player.hand.filter((c) => c.color === color && canPlay(ex, c)).sort((a, b) => a.value - b.value);
    const candidates = unknown.filter((c) => c.color === color && c.value > last);
    const opposing = enemy.expeditions[color];
    const base = calculateExpeditionScore(ex), options = [];
    for (let mask = 0; mask < 1 << hand.length; mask++) {
      const chosen = hand.filter((_, i) => mask & 1 << i), cost = chosen.length;
      if (cost > limit) continue;
      if (!ex.length && !cost) {
        options.push({ value: 0, cards: [], colors: [], turns: 0 });
        continue;
      }
      const combined = [...ex, ...chosen];
      const multiplier = 1 + combined.filter((c) => !c.value).length;
      const exact = calculateExpeditionScore(combined);
      options.push({ value: exact, cards: chosen.map((c) => c.id), colors: combined.length ? [color] : [], turns: cost });
      const remaining = Math.max(0, limit - cost);
      const contest = opposing.length ? Math.max(0.35, 1 - opposing.filter((c) => !c.value).length * 0.18 - 0.18) : 1;
      const probability = Math.min(0.4, remaining / Math.max(1, unknown.length) * weights.future * contest);
      const futureCount = Math.min(remaining, candidates.length * probability);
      const futureSum = sum(candidates) * (candidates.length ? futureCount / candidates.length : 0);
      const futureBonus = combined.length < 8 && combined.length + futureCount >= 8 ? 12 : 0;
      const variance = candidates.reduce((n, c) => n + c.value * c.value * probability * (1 - probability), 0);
      const exposure = Math.max(0, 20 - sum(combined));
      const risk = Math.min(exposure, Math.sqrt(variance)) * weights.risk * multiplier;
      const wagerRisk = Math.max(0, 20 - sum(combined) - futureSum) * Math.max(0, multiplier - 1) * 0.55;
      const value = exact + futureSum * multiplier + futureBonus - risk - wagerRisk;
      const reserved = Math.min(remaining, Math.ceil(futureCount));
      options.push({ value: Math.max(cost === 0 ? base : -Infinity, value), cards: chosen.map((c) => c.id), colors: combined.length ? [color] : [], turns: cost + reserved });
    }
    const next = Array(limit + 1).fill(null);
    for (let t = 0; t <= limit; t++) if (dp[t]) for (const option of options) {
      const n = t + option.turns;
      if (n > limit) continue;
      const value = dp[t].value + option.value;
      if (!next[n] || value > next[n].value) next[n] = { value, cards: [...dp[t].cards, ...option.cards], colors: [...dp[t].colors, ...option.colors], turns: n };
    }
    dp = next;
  }
  return dp.filter((p) => !!p).sort((a, b) => b.value - a.value)[0] ?? { value: 0, cards: [], colors: [], turns: 0 };
}
function opponentGift(v, c) {
  const ex = v.players[1 - v.me].expeditions[c.color];
  if (!canPlay(ex, c) || v.deckCount <= 1) return 0;
  const multiplier = 1 + ex.filter((x) => !x.value).length;
  if (!c.value) return ex.length ? 8 + ex.length * 3 : 3;
  if (ex.length) return c.value * multiplier + (ex.length === 7 ? 20 : 0) + 4;
  const collected = (v.events ?? []).filter((e) => e.actor !== v.me && e.type === "draw" && e.source === c.color).length;
  return Math.max(0, c.value - 4) * 0.7 + collected * (c.value || 6) * 0.8;
}
function afterPlay(v, action) {
  if (action.type !== "play" && action.type !== "discard") throw new Error("Expected card action");
  const card = v.players[v.me].hand.find((c) => c.id === action.cardId);
  const self = v.players[v.me];
  const next = { ...v, players: [...v.players], discards: { ...v.discards }, phase: "draw", forbidden: action.type === "discard" ? card.color : null };
  next.players[v.me] = { ...self, hand: self.hand.filter((c) => c.id !== card.id), handCount: self.hand.length - 1, expeditions: { ...self.expeditions } };
  if (action.type === "play") next.players[v.me].expeditions[card.color] = [...self.expeditions[card.color], card];
  else next.discards[card.color] = [...v.discards[card.color], card];
  return next;
}
function rankActions(v, weights = DEFAULT_WEIGHTS) {
  const budget = turnBudget(v), unknown = unseenCards(v), self = v.players[v.me];
  const target = planHand(v, budget, weights, unknown);
  const planned = new Set(target.cards);
  const result = [];
  for (const card of self.hand) {
    if (canPlay(self.expeditions[card.color], card)) {
      const action2 = { type: "play", cardId: card.id };
      const next2 = afterPlay(v, action2);
      const plan = planHand(next2, Math.max(0, budget - 1), weights, unknown);
      const ex = self.expeditions[card.color];
      const gain = calculateExpeditionScore([...ex, card]) - calculateExpeditionScore(ex);
      const progress = weights.tempo + (budget < 4 ? Math.max(0, gain) * 0.04 : 0);
      const lower = self.hand.filter((c) => c.color === card.color && c.id !== card.id && canPlay(ex, c) && (c.value < card.value || !c.value && card.value > 0));
      const skipped = lower.filter((c) => planned.has(c.id));
      const sequenceCost = budget > lower.length + 1 ? skipped.reduce((n, c) => n + (c.value || 8), 0) * (weights.sequence ?? 2) : 0;
      const missingLower = unknown.some((c) => c.color === card.color && c.value > (ex.at(-1)?.value ?? 0) && c.value < card.value);
      const supported = ex.length > 0 || sum(self.hand.filter((c) => c.color === card.color)) >= 20;
      const safeProgress = supported && planned.has(card.id) && (!card.value || !missingLower) ? weights.safeProgress ?? 6 : 0;
      result.push({ action: action2, score: plan.value + progress - sequenceCost + (planned.has(card.id) ? weights.commitment ?? 3 : 0) + safeProgress });
    }
    const action = { type: "discard", cardId: card.id };
    const next = afterPlay(v, action);
    const retention = planned.has(card.id) ? weights.retention ?? 12 : 0;
    result.push({ action, score: planHand(next, Math.max(0, budget - 1), weights, unknown).value - opponentGift(v, card) * Math.max(0.8, weights.denial) - retention });
  }
  return result.sort((a, b) => b.score - a.score);
}
function addDraw(v, c, source) {
  const self = v.players[v.me], players = [...v.players];
  players[v.me] = { ...self, hand: [...self.hand, c], handCount: self.handCount + 1 };
  return { ...v, players, deckCount: v.deckCount - (source === "deck" ? 1 : 0), discards: source === "deck" ? v.discards : { ...v.discards, [source]: v.discards[source].slice(0, -1) } };
}
function chooseDraw(v, weights = DEFAULT_WEIGHTS) {
  const unknown = unseenCards(v);
  const deckBudget = Math.floor(Math.max(0, v.deckCount - 1) / 2);
  const pileBudget = Math.floor(v.deckCount / 2);
  const base = planHand(v, deckBudget, weights, unknown).value;
  let deckValue = base;
  if (deckBudget > 0 && unknown.length) deckValue = unknown.reduce((n, c) => n + planHand(addDraw(v, c, "deck"), deckBudget, weights, unknown.filter((x) => x.id !== c.id)).value, 0) / unknown.length;
  if (v.deckCount === 1) return { type: "draw", source: "deck" };
  let best = deckValue + weights.drawThreshold, source = "deck";
  for (const color of COLORS) {
    const card = v.discards[color].at(-1);
    if (!card || v.forbidden === color) continue;
    const next = addDraw(v, card, color);
    const plan = planHand(next, pileBudget, weights, unknown);
    const value = plan.value;
    const without = planHand(v, pileBudget, weights, unknown);
    const useful = plan.cards.includes(card.id) && value > without.value + 0.25;
    const extendsPlan = v.deckCount <= 8 && without.cards.length > deckBudget && without.value > base + weights.drawThreshold && !v.discarded[v.me].some((c) => c.id === card.id);
    if (!useful && !extendsPlan) continue;
    const denial = opponentGift(v, card) * weights.denial * 0.22;
    if (value + denial > best) {
      best = value + denial;
      source = color;
    }
  }
  return { type: "draw", source };
}
function plannerAction(v, weights = DEFAULT_WEIGHTS) {
  return v.phase === "draw" ? chooseDraw(v, weights) : rankActions(v, weights)[0].action;
}

// src/game/search.ts
function sampleWorld(v, rng) {
  const unknown = unseenCards(v), available = new Set(unknown.map((c) => c.id));
  const known = /* @__PURE__ */ new Map();
  for (const event of v.events ?? []) {
    if (event.actor === v.me) continue;
    if (event.type === "draw" && event.card && available.has(event.card.id)) known.set(event.card.id, event.card);
    else if (event.card) known.delete(event.card.id);
  }
  const enemyCount = v.players[1 - v.me].handCount;
  const pinned = [...known.values()].slice(0, enemyCount);
  const shuffled = shuffle(unknown.filter((c) => !known.has(c.id)), rng);
  const enemy = [...pinned, ...shuffled.splice(0, Math.max(0, enemyCount - pinned.length))];
  const players = v.players.map((p, i) => ({ expeditions: p.expeditions, hand: i === v.me ? p.hand : enemy }));
  return { id: v.id, players, deck: shuffled.slice(0, v.deckCount), discards: v.discards, turn: v.turn, phase: v.phase, round: v.round, results: v.results, forbidden: v.forbidden, log: [], discarded: v.discarded, revision: v.revision, events: v.events };
}
function evaluate(g, me, weights) {
  if (g.phase === "result" || g.phase === "finished") return g.results.at(-1).totals[me] - g.results.at(-1).totals[1 - me];
  return planHand(viewFor(g, me), Math.ceil(g.deck.length / 2), weights).value - planHand(viewFor(g, 1 - me), Math.ceil(g.deck.length / 2), weights).value;
}
function searchAction(v, weights, rng, samples = 6) {
  if (v.phase === "draw") return plannerAction(v, weights);
  const ranked = rankActions(v, weights);
  const candidates = ranked.filter((x) => x.score >= ranked[0].score - 7).slice(0, 3);
  if (candidates.length === 1 || v.deckCount <= 1) return candidates[0].action;
  const totals = candidates.map(() => 0);
  for (let i = 0; i < samples; i++) {
    const root = sampleWorld(v, rng);
    for (let j = 0; j < candidates.length; j++) {
      let g = applyAction(root, v.me, candidates[j].action);
      for (let turn = 0; turn < 3; turn++) {
        if (g.phase === "result" || g.phase === "finished") break;
        if (g.phase === "play") g = applyAction(g, g.turn, plannerAction(viewFor(g, g.turn), weights));
        if (g.phase === "draw") g = applyAction(g, g.turn, plannerAction(viewFor(g, g.turn), weights));
      }
      totals[j] += evaluate(g, v.me, weights);
    }
  }
  let best = 0;
  for (let i = 1; i < candidates.length; i++) if (totals[i] / samples + 0.5 * candidates[i].score > totals[best] / samples + 0.5 * candidates[best].score) best = i;
  return candidates[best].action;
}

// src/game/ai-weights.json
var ai_weights_default = {
  future: 1.24,
  risk: 0.96,
  denial: 2.12,
  tempo: 1.44,
  drawThreshold: 2.5,
  retention: 2,
  sequence: 3.31,
  commitment: 0.33,
  safeProgress: 7.3
};

// src/game/ai.ts
function chooseAction2(v, level, rng = random) {
  if (level === "Easy") return chooseAction(v, "Normal", rng);
  const weights = ai_weights_default;
  return level === "Hard" ? searchAction(v, weights, rng) : plannerAction(v, weights);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  chooseAction
});
