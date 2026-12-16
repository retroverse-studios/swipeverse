import { describe, it, expect } from 'vitest';
import { testDeck, sampledCoin, type Reads } from './deckTester.ts';
import { INITIAL_STATS, MIN_STAT_VALUE, MAX_STAT_VALUE } from '../constants';
import { starterDecks } from './deckTester.fixtures';
import type { Deck, Stats } from '../types';

type Fx = Partial<Stats>;
const card = (left: Fx, right: Fx, leftNext?: number, rightNext?: number) => ({
  prompt: 'p',
  leftChoice: { text: 'l', effects: left, nextCardIndex: leftNext },
  rightChoice: { text: 'r', effects: right, nextCardIndex: rightNext },
});
const deck = (...cards: Deck['cards']): Deck => ({ name: 'Test', cards });
const at = (d: Deck, reads?: Reads) => testDeck(d, { reads }).perDifficulty[1];

describe('testDeck', () => {
  it('assumes the same bars as the game', () => {
    expect(INITIAL_STATS).toEqual({ Power: 50, Wealth: 50, People: 50, Knowledge: 50 });
    expect([MIN_STAT_VALUE, MAX_STAT_VALUE]).toEqual([0, 100]);
  });

  it('works out random play exactly', () => {
    // Dies only on two lefts in a row: three games in four are won.
    const d = deck(card({ Power: -25 }, { Power: 5 }), card({ Power: -25 }, { Power: 5 }));
    expect(at(d).coin).toBeCloseTo(0.75);
    expect(at(d).ways).toEqual({ L: false, R: true, LR: true, RL: true });
    expect(at(d).deaths.Power[0]).toBeCloseTo(1);
  });

  it('handles a loop that can go on for ever', () => {
    // Left repeats the card, right wins: sooner or later a coin gets out.
    const d = deck(card({}, {}, 0, 1), card({}, {}));
    expect(at(d).coin).toBeCloseTo(1);
    expect(at(d).ways.L).toBe(false);
  });

  it('tells a wiring fault from a balance fault', () => {
    const loop = testDeck(deck(card({}, {}, 0, 0), card({}, {})));
    expect(loop.fails.join()).toContain('No route leads');
    const deadly = testDeck(deck(card({ Power: -50 }, { Power: 50 }), card({}, {})));
    expect(deadly.perDifficulty[1].winnable).toBe('no');
    expect(deadly.fails.join()).toContain('Soften');
  });

  it('fails a deck that cannot be lost or is far too easy', () => {
    const fails = testDeck(deck(card({ Power: 5 }, { Power: -5 }), card({}, {}))).fails.join();
    expect(fails).toContain('Cannot be lost');
    expect(fails).toContain('Far too easy');
  });

  it('sees when the best answer depends on the bars', () => {
    // Card 2 undoes or doubles card 1, so the right answer is whichever goes back.
    const d = deck(card({ Power: 30 }, { Power: -30 }), card({ Power: 30 }, { Power: -30 }));
    expect(at(d).cards[1].kind).toBe('depends');
    const fixed = deck(card({ Power: 5 }, { Power: -5 }), card({ Wealth: -50 }, { Wealth: 5 }), card({}, {}));
    expect(at(fixed).cards[1].kind).toBe('right');
    expect(at(fixed).cards[0].kind).toBe('idle');
  });

  it('plays a reader who wins when the words are fair and loses when they mislead', () => {
    const d = deck(card({ Power: -50 }, { Power: 10 }), card({}, {}));
    const reads = (l: string, r: string): Reads => ({ '0L': { text: 'l', Power: l }, '0R': { text: 'r', Power: r } });
    expect(at(d, reads('-', '+')).reader).toBeCloseTo(0.95);
    // Told that 50 up is no danger and 10 down is, the reader still avoids the big move.
    const trap = deck(card({ Power: -10, Wealth: -50 }, { Power: 10 }), card({}, {}));
    const report = testDeck(trap, { reads: { '0L': { text: 'old words', Power: '+', Wealth: '-' } } });
    expect(report.words?.stale).toEqual(['#1L', '#1R']);
    expect(report.words).toMatchObject({ right: 1, total: 3 });
  });

  it('follows stat branches', () => {
    const d = deck(card({ Power: 10 }, { Power: -10 }), card({}, {}, 2, 2), card({}, {}));
    d.cards[0].leftChoice.branches = [{ stat: 'Power', gte: 60, nextCardIndex: 2 }];
    expect(at(d).cardsPerGame).toBeCloseTo(2.5);
  });

  it('falls back to sampling when there are too many states', () => {
    const d = deck(...Array.from({ length: 12 }, () => card({ Power: 3, Wealth: -2 }, { People: 4 })));
    const report = testDeck(d, { cap: 20 });
    expect(report.perDifficulty[1].complete).toBe(false);
    expect(report.perDifficulty[1].coin).toBe(1);
  });
});

describe('starter decks', () => {
  it.each(starterDecks)('%s passes the tester', (_, d) => {
    expect(testDeck(d).fails).toEqual([]);
  });

  it('sampling agrees with the exact figure', () => {
    const [, d] = starterDecks[0];
    expect(Math.abs(sampledCoin(d, 'standard', 20000) - at(d).coin)).toBeLessThan(0.03);
  });
});
