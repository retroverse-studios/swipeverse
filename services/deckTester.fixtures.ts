import cyberpunk from '../decks/cyberpunk.json';
import mystical from '../decks/mystical.json';
import space from '../decks/space.json';
import type { Deck } from '../types';

export const starterDecks = Object.entries({ cyberpunk, mystical, space }) as unknown as [string, Deck][];
