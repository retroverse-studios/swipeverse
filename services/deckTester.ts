/**
 * Deck tester: is a deck winnable, fair, and are its decisions interesting?
 *
 * One copy, used by the editor's Analyze button, by scripts/test-decks.mjs, by
 * the deck generators and by the store's check on new decks. Node runs this
 * file directly, so it may only import other plain .ts files, by full name.
 *
 * It lists every state a game can reach (card + four bars), then works out the
 * chance of winning from each one. The figures are exact, not sampled, unless
 * a deck has too many states; then only the coin is played, many times over.
 *
 * The players:
 *   coin      picks a side at random.
 *   one way   always left, always right, or turn about. One fixed game each.
 *   careful   sees what each answer does and picks the one that leaves the
 *             bars nearest the middle.
 *   reader    picks the same way, but only knows what the app shows (which
 *             bars move, and roughly how much) and guesses the direction from
 *             the words. The guesses are made blind, by scripts/read-sheets.mjs.
 * Careful and reader slip and answer at random one time in ten, like people do.
 *
 * "Does the best answer depend on the bars?" compares the two sides of a card
 * by how often a coin would go on to win after each one.
 */

import type { Choice, Deck, StatName, Stats } from '../types';
import { resolveNextIndex, possibleNextIndices } from './branching.ts';
import { applyDifficultyModifier, type Difficulty } from './gameHistory.ts';

export const STATS: StatName[] = ['Power', 'Wealth', 'People', 'Knowledge'];
export const DIFFICULTIES: Difficulty[] = ['easy', 'standard', 'hard'];
export const WAYS = ['L', 'R', 'LR', 'RL'] as const;
const SIDES = ['leftChoice', 'rightChoice'] as const;
const START = 50;
const TOP = 100;
const SLIP = 0.1;

/** The limits. FAIL blocks a deck, WARN is advice. Coin figures are at Standard. */
export const LIMITS = {
  coinFailLow: 0.03,
  coinFailHigh: 0.9,
  coinWarnLow: 0.1,
  coinWarnHigh: 0.8,
  dependsWarn: 0.25, // share of cards whose best answer depends on the bars
  idleWarn: 0.25, // share of cards where the answer hardly matters
  sameNextWarn: 0.75, // share of cards whose answers both lead to the same place
  readerWarn: 0.5,
  wordsWarn: 0.75, // share of effects whose direction the words give away
};

export type Side = (typeof SIDES)[number];
type Way = (typeof WAYS)[number];
type Bars = number[];
/** Blind guesses, keyed "3L": the answer's text, and + - or ? for each bar it moves. */
export type Reads = Record<string, { text: string } & Partial<Record<StatName, string>>>;

interface State {
  index: number;
  bars: Bars;
  /** For each side: 'win', 'lose', or the number of the next state. */
  to: ('win' | 'lose' | number)[];
  after: Bars[];
}

export interface CardReport {
  index: number;
  /** Best side: depends on the bars, nearly always the same one, or hardly matters. */
  kind: 'depends' | 'left' | 'right' | 'idle' | 'unseen';
  /** How far the answer moves a coin's chance of winning, on average. */
  swing: number;
  sameNext: boolean;
}

export interface DifficultyReport {
  difficulty: Difficulty;
  /** False when the deck has too many states: the coin is then sampled, and the rest is missing. */
  complete: boolean;
  winnable: 'yes' | 'no' | 'unknown';
  losable: 'yes' | 'no' | 'unknown';
  winningLine?: Side[];
  coin: number;
  careful: number;
  reader?: number;
  ways: Record<Way, boolean>;
  cardsPerGame: number;
  /** Share of the coin's losses on each bar: [emptied, filled]. */
  deaths: Record<StatName, [number, number]>;
  cards: CardReport[];
}

export interface WordsReport {
  right: number;
  total: number;
  misread: { card: number; side: Side; text: string; stats: StatName[] }[];
  /** Answers that changed since they were read, or were never read. */
  stale: string[];
}

export interface DeckReport {
  perDifficulty: DifficultyReport[];
  words?: WordsReport;
  /** Cards where a choice is expected: every card but those that only end the story. */
  decisions: number;
  sameNext: number;
  fails: string[];
  warnings: string[];
}

const letter = (side: Side) => (side === 'leftChoice' ? 'L' : 'R');
const asStats = (bars: Bars): Stats => ({ Power: bars[0], Wealth: bars[1], People: bars[2], Knowledge: bars[3] });
const percent = (n: number) => `${Math.round(n * 100)}%`;
const cardList = (cards: number[]) => cards.map(i => `#${i + 1}`).join(', ');

function explore(deck: Deck, difficulty: Difficulty, cap: number): { states: State[]; complete: boolean } {
  const fx = deck.cards.map(card => SIDES.map(side => STATS.map(s => applyDifficultyModifier(card[side].effects[s] || 0, difficulty))));
  const states: State[] = [];
  const ids = new Map<number, number>();
  const visit = (index: number, bars: Bars): number => {
    const key = bars.reduce((k, v) => k * 101 + v, index);
    let id = ids.get(key);
    if (id === undefined) {
      id = states.length;
      ids.set(key, id);
      states.push({ index, bars, to: [], after: [] });
    }
    return id;
  };
  visit(0, STATS.map(() => START));
  for (let at = 0; at < states.length; at++) {
    if (states.length > cap) return { states, complete: false };
    const state = states[at];
    SIDES.forEach((side, n) => {
      const bars = state.bars.map((v, i) => Math.max(0, Math.min(TOP, v + fx[state.index][n][i])));
      state.after.push(bars);
      if (bars.some(v => v <= 0 || v >= TOP)) { state.to.push('lose'); return; }
      const next = resolveNextIndex(deck.cards[state.index][side], asStats(bars), state.index);
      state.to.push(next >= deck.cards.length ? 'win' : next < 0 ? 'lose' : visit(next, bars));
    });
  }
  return { states, complete: true };
}

const worth = (to: State['to'][number], value: Float64Array) => (to === 'win' ? 1 : to === 'lose' ? 0 : value[to]);

/** Chance of winning from every state, for a player who goes left with chance `left(state)`. */
function chances(states: State[], left: (s: State) => number): Float64Array {
  const value = new Float64Array(states.length);
  const p = states.map(left);
  // Mostly settled after a few passes; loops need more.
  for (let pass = 0; pass < 2000; pass++) {
    let change = 0;
    for (let i = states.length - 1; i >= 0; i--) {
      const v = p[i] * worth(states[i].to[0], value) + (1 - p[i]) * worth(states[i].to[1], value);
      change = Math.max(change, Math.abs(v - value[i]));
      value[i] = v;
    }
    if (change < 1e-7) break;
  }
  return value;
}

/** How bad a set of bars looks: distance from the middle, with the ends far worse. */
const risk = (bars: Bars) =>
  bars.reduce((sum, v) => sum + (v - START) ** 2, 0) + (bars.some(v => v <= 0 || v >= TOP) ? 1e6 : 0);

const slipping = (a: number, b: number) => (a === b ? 0.5 : a < b ? 1 - SLIP / 2 : SLIP / 2);

/** The size a player takes from the glow on a bar. */
const glow = (effect: number) => (effect === 0 ? 0 : Math.abs(effect) <= 8 ? 5 : Math.abs(effect) <= 17 ? 12 : 24);

function readerPolicy(deck: Deck, difficulty: Difficulty, reads: Reads) {
  const guess = deck.cards.map((card, i) => SIDES.map(side => STATS.map(s => {
    const sign = reads[`${i}${letter(side)}`]?.[s];
    return (sign === '+' ? 1 : sign === '-' ? -1 : 0) * glow(applyDifficultyModifier(card[side].effects[s] || 0, difficulty));
  })));
  return (s: State) => {
    const [a, b] = guess[s.index].map(fx => risk(s.bars.map((v, i) => v + fx[i])));
    return slipping(a, b);
  };
}

/** How often random swiping wins, by playing it out. Quick, but only roughly right. */
export function sampledCoin(deck: Deck, difficulty: Difficulty, runs = 2500): number {
  let wins = 0;
  for (let run = 0; run < runs; run++) {
    let index = 0;
    let bars = STATS.map(() => START);
    for (let turn = 0; turn < 500; turn++) {
      const choice = deck.cards[index][SIDES[Math.random() < 0.5 ? 0 : 1]];
      bars = bars.map((v, i) => v + applyDifficultyModifier(choice.effects[STATS[i]] || 0, difficulty));
      if (bars.some(v => v <= 0 || v >= TOP)) break;
      index = resolveNextIndex(choice, asStats(bars), index);
      if (index >= deck.cards.length) wins++;
      if (index >= deck.cards.length || index < 0) break;
    }
  }
  return wins / runs;
}

function shortestWin(states: State[]): Side[] | undefined {
  const from = new Map<number, [number, number]>();
  const queue = [0];
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    for (let n = 0; n < states[id].to.length; n++) {
      const to = states[id].to[n];
      if (to === 'win') {
        const line = [SIDES[n]];
        for (let at = id; at !== 0;) {
          const [parent, side] = from.get(at)!;
          line.unshift(SIDES[side]);
          at = parent;
        }
        return line;
      }
      if (typeof to === 'number' && to !== 0 && !from.has(to)) {
        from.set(to, [id, n]);
        queue.push(to);
      }
    }
  }
  return undefined;
}

function oneWay(states: State[], way: Way): boolean {
  let at = 0;
  for (let turn = 0; turn < 1000; turn++) {
    const to = states[at].to[way[turn % way.length] === 'L' ? 0 : 1];
    if (typeof to === 'string') return to === 'win';
    at = to;
  }
  return false; // going round in circles
}

export function sameNext(deck: Deck, index: number): boolean {
  const key = (choice: Choice) => JSON.stringify(possibleNextIndices(choice, index).map(n => Math.min(n, deck.cards.length)).sort());
  return key(deck.cards[index].leftChoice) === key(deck.cards[index].rightChoice);
}

/** A card whose answers both end the story is an epilogue, not a decision. */
function isEnding(deck: Deck, index: number): boolean {
  return SIDES.every(side => possibleNextIndices(deck.cards[index][side], index).every(n => n >= deck.cards.length));
}

function testAt(deck: Deck, difficulty: Difficulty, reads: Reads | undefined, cap: number): DifficultyReport {
  const { states, complete } = explore(deck, difficulty, cap);
  const line = shortestWin(states);
  const lost = states.some(s => s.to.includes('lose'));
  const report: DifficultyReport = {
    difficulty,
    complete,
    winnable: line ? 'yes' : complete ? 'no' : 'unknown',
    losable: lost ? 'yes' : complete ? 'no' : 'unknown',
    winningLine: line,
    coin: NaN,
    careful: NaN,
    ways: { L: false, R: false, LR: false, RL: false },
    cardsPerGame: NaN,
    deaths: { Power: [0, 0], Wealth: [0, 0], People: [0, 0], Knowledge: [0, 0] },
    cards: [],
  };
  if (!complete) {
    report.coin = sampledCoin(deck, difficulty, 5000);
    return report;
  }

  const coin = chances(states, () => 0.5);
  report.coin = coin[0];
  report.careful = chances(states, s => slipping(risk(s.after[0]), risk(s.after[1])))[0];
  if (reads) report.reader = chances(states, readerPolicy(deck, difficulty, reads))[0];
  for (const way of WAYS) report.ways[way] = oneWay(states, way);

  // Follow the coin through the deck: how often each state comes up.
  const tally = deck.cards.map(() => ({ seen: 0, left: 0, right: 0, swing: 0 }));
  let now = new Map<number, number>([[0, 1]]);
  let turns = 0;
  let losses = 0;
  for (let turn = 0; turn < 1000 && now.size > 0; turn++) {
    const next = new Map<number, number>();
    for (const [id, p] of now) {
      const s = states[id];
      const card = tally[s.index];
      const gap = worth(s.to[0], coin) - worth(s.to[1], coin);
      turns += p;
      card.seen += p;
      card.swing += p * Math.abs(gap);
      if (gap > 0.02) card.left += p;
      else if (gap < -0.02) card.right += p;
      s.to.forEach((to, n) => {
        if (typeof to === 'number') {
          if (p > 1e-9) next.set(to, (next.get(to) ?? 0) + p / 2);
        } else if (to === 'lose') {
          const ends = STATS.filter((_, i) => s.after[n][i] <= 0 || s.after[n][i] >= TOP);
          losses += p / 2;
          ends.forEach(stat => { report.deaths[stat][s.after[n][STATS.indexOf(stat)] <= 0 ? 0 : 1] += p / 2 / ends.length; });
        }
      });
    }
    now = next;
  }
  report.cardsPerGame = turns;
  if (losses > 0) for (const stat of STATS) report.deaths[stat] = report.deaths[stat].map(v => v / losses) as [number, number];

  report.cards = tally.map((c, index) => {
    const matters = c.left + c.right;
    const kind = c.seen === 0 ? 'unseen'
      : matters / c.seen < 0.1 ? 'idle'
        : Math.min(c.left, c.right) / matters >= 0.15 ? 'depends'
          : c.left > c.right ? 'left' : 'right';
    return { index, kind, swing: c.seen ? c.swing / c.seen : 0, sameNext: sameNext(deck, index) };
  });
  return report;
}

/** Is it the wiring, or do the bars kill every route? */
function whyUnwinnable(deck: Deck): string {
  const size = deck.cards.length;
  const reaches = new Set<number>();
  for (let before = -1; before !== reaches.size;) {
    before = reaches.size;
    deck.cards.forEach((card, i) => {
      if (SIDES.some(side => possibleNextIndices(card[side], i).some(n => n >= size || reaches.has(n)))) reaches.add(i);
    });
  }
  if (!reaches.has(0)) {
    return `No route leads from the first card to the end, whatever the bars do. Cards that can never get there: ${cardList(deck.cards.map((_, i) => i).filter(i => !reaches.has(i)))}. Point one of them at a later card.`;
  }
  const harshest = deck.cards.flatMap((card, i) => SIDES.flatMap(side => STATS.map(stat => ({ i, side, stat, size: Math.abs(card[side].effects[stat] || 0) }))))
    .sort((a, b) => b.size - a.size).slice(0, 3);
  return `The cards lead to the end, but a bar empties or fills on every route. Soften the biggest effects first: ${harshest.map(h => `#${h.i + 1}${letter(h.side)} ${h.stat}`).join(', ')}.`;
}

function checkWords(deck: Deck, reads: Reads): WordsReport {
  const words: WordsReport = { right: 0, total: 0, misread: [], stale: [] };
  deck.cards.forEach((card, index) => SIDES.forEach(side => {
    const moved = STATS.filter(s => card[side].effects[s]);
    const guess = reads[`${index}${letter(side)}`];
    if (!moved.length) return;
    if (!guess || guess.text !== card[side].text || STATS.some(s => Boolean(guess[s]) !== moved.includes(s))) {
      words.stale.push(`#${index + 1}${letter(side)}`);
    }
    const wrong = moved.filter(s => guess?.[s] !== (card[side].effects[s]! > 0 ? '+' : '-'));
    words.total += moved.length;
    words.right += moved.length - wrong.length;
    if (wrong.length) words.misread.push({ card: index, side, text: card[side].text, stats: wrong });
  }));
  return words;
}

/** Test a deck. `cap` limits the states looked at, for decks that loop a lot. */
export function testDeck(deck: Deck, options: { reads?: Reads | null; cap?: number } = {}): DeckReport {
  const reads = options.reads ?? undefined;
  const perDifficulty = DIFFICULTIES.map(d => testAt(deck, d, reads, options.cap ?? 2_000_000));
  const standard = perDifficulty[1];
  const playable = deck.cards.map((_, i) => i).filter(i => !isEnding(deck, i));
  const same = playable.filter(i => sameNext(deck, i));
  const report: DeckReport = {
    perDifficulty,
    words: reads && checkWords(deck, reads),
    decisions: playable.length,
    sameNext: same.length,
    fails: [],
    warnings: [],
  };
  const { fails, warnings } = report;

  for (const d of perDifficulty) {
    if (d.winnable === 'no') fails.push(`Cannot be won at ${d.difficulty}. ${whyUnwinnable(deck)}`);
    if (d.losable === 'no') fails.push(`Cannot be lost at ${d.difficulty}.`);
    if (!d.complete) warnings.push(`Too many ways through to test fully at ${d.difficulty}. Loops that keep changing the bars are the usual cause.`);
  }
  if (standard.winnable === 'no') return report;

  const coin = percent(standard.coin);
  if (standard.coin > LIMITS.coinFailHigh) fails.push(`Far too easy: swiping at random wins ${coin} at standard (limit ${percent(LIMITS.coinFailHigh)}).`);
  else if (standard.coin > LIMITS.coinWarnHigh) warnings.push(`Easy: swiping at random wins ${coin} at standard. Make some effects bigger.`);
  if (standard.coin < LIMITS.coinFailLow) fails.push(`Far too harsh: swiping at random wins ${(standard.coin * 100).toFixed(1)}% at standard (limit ${percent(LIMITS.coinFailLow)}).`);
  else if (standard.coin < LIMITS.coinWarnLow) warnings.push(`Harsh: swiping at random wins ${coin} at standard.`);

  if (!standard.complete) return report;

  // The bar and end that kills most often is the first thing to fix.
  const worst = STATS.flatMap(s => ([0, 1] as const).map(end => ({ s, end, share: standard.deaths[s][end] }))).sort((a, b) => b.share - a.share)[0];
  if (worst.share > 0.4) {
    warnings.push(`${percent(worst.share)} of random losses are ${worst.s} ${worst.end ? 'filling up' : 'running out'}. Give more answers that ${worst.end ? 'lower' : 'raise'} it.`);
  }
  for (const way of ['L', 'R'] as const) {
    if (standard.ways[way]) warnings.push(`Only ever swiping ${way === 'L' ? 'left' : 'right'} wins at standard. Swap the two answers on a card or two.`);
  }

  const cards = standard.cards.filter(c => playable.includes(c.index) && c.kind !== 'unseen');
  const pick = (...kinds: CardReport['kind'][]) => cards.filter(c => kinds.includes(c.kind));
  const depends = pick('depends');
  const idle = pick('idle');
  if (depends.length / cards.length < LIMITS.dependsWarn) {
    const fixed = pick('left', 'right').sort((a, b) => b.swing - a.swing).slice(0, 5);
    warnings.push(`The best answer depends on the bars on only ${depends.length} of ${cards.length} cards. One side is nearly always better on others, most of all ${fixed.map(c => `#${c.index + 1} (${c.kind})`).join(', ')}.`);
  }
  if (idle.length / cards.length > LIMITS.idleWarn) warnings.push(`The answer hardly matters on ${idle.length} of ${cards.length} cards: ${cardList(idle.map(c => c.index))}.`);
  if (same.length / playable.length >= LIMITS.sameNextWarn) {
    warnings.push(`Both answers lead to the same place on ${same.length} of ${playable.length} cards, so choices seldom change the story. Send some answers to different cards.`);
  }
  const unseen = standard.cards.filter(c => c.kind === 'unseen');
  if (unseen.length) warnings.push(`Never reached at standard: ${cardList(unseen.map(c => c.index))}.`);
  if (standard.careful < 0.5) warnings.push(`Even a careful player wins only ${percent(standard.careful)} at standard.`);

  if (report.words) {
    const { right, total, stale, misread } = report.words;
    if (stale.length) warnings.push(`Needs a fresh blind read: ${stale.join(', ')}.`);
    if (right / total < LIMITS.wordsWarn) {
      const worstReads = [...misread].sort((a, b) => b.stats.length - a.stats.length).slice(0, 5);
      warnings.push(`The words give away only ${percent(right / total)} of the effects. Most misread: ${worstReads.map(m => `#${m.card + 1}${letter(m.side)} (${m.stats.join(', ')})`).join('; ')}.`);
    }
    if (standard.reader! < LIMITS.readerWarn) warnings.push(`Someone going by the words wins only ${percent(standard.reader!)} at standard.`);
  }
  return report;
}
