/**
 * What makes a card a real decision, in words for a deck-writing model. Shared
 * by the app's Story Director and the deck generation scripts. The deck tester
 * (deckTester.ts) measures the same things afterwards.
 */
export const DECISION_RULES = `Make every card a real decision. Each answer must give something up: it raises at least one stat and lowers at least one other, so the better answer depends on which stats are high or low when the card appears. Never write a card with one obviously right answer. The words of an answer must hint at which stats it moves and which way. Across the deck, balance each stat's rises against its falls, and do not put the bold, costly or cautious answers always on the same side. Where the story allows, send the two answers to different cards so the choice changes what happens next.`;
