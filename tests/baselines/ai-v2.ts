import {type Action,type Card,type Color,type View,canPlay,createDeck,random} from '../../src/game/engine';
export type Difficulty = 'Easy' | 'Normal' | 'Hard';

/** The AI receives the same private/public projection as a human player. */
export function chooseAction(v: View, level: Difficulty, rng = random): Action {
  const self = v.players[v.me];
  const opponent = v.players[1 - v.me];
  const turnsLeft = Math.max(1, Math.ceil(v.deckCount / 2));
  const visible = new Set([
    ...self.hand,
    ...Object.values(v.discards).flat(),
    ...v.players.flatMap(p => Object.values(p.expeditions).flat()),
  ].map(c => c.id));
  const unseen = createDeck().filter(c => !visible.has(c.id));
  const legal = (c: Card) => canPlay(self.expeditions[c.color], c);

  function outlook(color: Color, extra?: Card) {
    const expedition = self.expeditions[color];
    const last = expedition.at(-1)?.value ?? 0;
    const held = [...self.hand, ...(extra ? [extra] : [])]
      .filter(c => c.color === color && c.value > last)
      .sort((a, b) => a.value - b.value);
    const affordable = held.slice(Math.max(0, held.length - turnsLeft));
    const knownSum = expedition.reduce((n, c) => n + c.value, 0)
      + affordable.reduce((n, c) => n + c.value, 0);
    // Unknown cards are an expectation, never a peek at the actual deck/hand.
    const available = unseen.filter(c => c.color === color && c.value > last && c.id !== extra?.id);
    const acquisition = Math.min(.24, Math.max(0, turnsLeft - held.length) / Math.max(1, unseen.length));
    const future = available.reduce((n, c) => n + c.value, 0) * acquisition;
    return { expedition, held, projected: knownSum + future, knownSum };
  }

  function keepValue(c: Card) {
    if (!legal(c)) return 0;
    const plan = outlook(c.color, self.hand.some(x => x.id === c.id) ? undefined : c);
    const invested = 1 + plan.expedition.filter(x => !x.value).length;
    if (!c.value) return plan.projected > 25 && plan.knownSum >= 18 && turnsLeft > plan.held.length
      ? Math.min(14, (plan.projected - 20) * .7) : 1;
    if (plan.expedition.length) return 5 + c.value * invested;
    return plan.projected >= 20 ? 3 + c.value * .8 : c.value * .2;
  }

  if (v.phase === 'draw') {
    if (level !== 'Easy') {
      const picks = Object.entries(v.discards)
        .filter(([color, cards]) => color !== v.forbidden && cards.length)
        .map(([color, cards]) => ({ color: color as Color, value: keepValue(cards.at(-1)!) }))
        .sort((a, b) => b.value - a.value);
      if (picks[0]?.value > 6 && rng() > .12) return { type: 'draw', source: picks[0].color };
    }
    return { type: 'draw', source: 'deck' };
  }

  if (level === 'Easy') {
    const playable = self.hand.filter(legal);
    if (playable.length && rng() < .8) {
      const card = playable.sort((a, b) => a.value - b.value)[Math.floor(rng() * Math.min(3, playable.length))];
      return { type: 'play', cardId: card.id };
    }
    const card = [...self.hand].sort((a, b) => keepValue(a) - keepValue(b))[0];
    return { type: 'discard', cardId: card.id };
  }

  const candidates: { action: Action; score: number }[] = [];
  for (const card of self.hand) {
    const plan = outlook(card.color);
    if (legal(card)) {
      const multiplier = 1 + plan.expedition.filter(c => !c.value).length;
      const skipped = self.hand.filter(c => c.id !== card.id && c.color === card.color && legal(c) && c.value < card.value);
      const haveTime = turnsLeft > plan.held.length;
      let score: number;
      if (!card.value) {
        score = plan.projected >= 25 && plan.knownSum >= 18 && haveTime ? 13 + (plan.projected - 20) * .45 : -18;
      } else if (plan.expedition.length) {
        score = 10 + card.value * multiplier * (haveTime ? .35 : 1.2);
      } else {
        // Starting costs 20 points. A credible sequence may justify starting early.
        score = (plan.projected - 22) * 1.4 + 2;
        if (plan.held.length < 2 && plan.knownSum < 20) score -= 7;
      }
      score -= skipped.reduce((n, c) => n + (c.value || 8) + 4, 0) * (haveTime ? 1.4 : .15);
      if (level === 'Hard') {
        if (plan.expedition.length + plan.held.length >= 8) score += 5;
        if (!plan.expedition.length && turnsLeft < plan.held.length + 1) score -= 8;
      }
      candidates.push({ action: { type: 'play', cardId: card.id }, score });
    }
    // Discard has a modest tempo benefit, not the inverse of the play penalty.
    let discardScore = 1 - keepValue(card);
    if (level === 'Hard' && canPlay(opponent.expeditions[card.color], card)) {
      discardScore -= opponent.expeditions[card.color].length ? card.value * 1.3 + 4 : 1;
    }
    candidates.push({ action: { type: 'discard', cardId: card.id }, score: discardScore });
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].action;
}

