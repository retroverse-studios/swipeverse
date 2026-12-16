# Deck quality

A good deck can be won, can be lost, and gives the player interesting decisions. The deck tester measures what it can of that. It cannot tell whether a dilemma feels worth caring about, so every deck is also played by a person.

```bash
npm run test:decks                                  # every deck: bundled, and the store's next door
npm run test:decks -- --only the-perimeter --detail # one deck, card by card
npm run test:decks -- path/to/new-deck.json --detail
```

The editor's **⚖ Analyze** button runs the same tests, without the reader. So do the deck generators and the store's check on every pull request.

## The players

| Player | How they play |
| --- | --- |
| Random | Left or right by coin toss |
| One way | Only left (L), only right (R), or turn about (LR, RL) |
| Careful | Sees what each answer does, and keeps the bars near the middle |
| Reader | The same, but has to guess which way each bar goes from the words |

Careful and reader slip and answer at random one time in ten. The figures are exact: the tester works through every position a game can reach, unless a deck has too many.

## The columns

- **Random, Careful, Reader**: how often each wins. Standard difficulty, unless it says otherwise.
- **One way**: which one-way habits win. A story deck is the same every time, so each habit either wins or loses.
- **Words**: how many effects go the way the words suggest.
- **Depends**: cards where the best answer depends on how the bars stand. These are the interesting ones. The rest have one side that is nearly always better.
- **Idle**: cards where the answer hardly changes the chance of winning. The last card is always one.
- **Same next**: cards whose two answers lead to the same card.

"Best" means the side after which random play goes on to win more often. It is a guide, not a judgement of the writing.

## What fails a deck

It cannot be won or cannot be lost at some difficulty, or random play wins more than 90% or less than 3% at Standard. Everything else is advice. The limits are at the top of [`services/deckTester.ts`](../services/deckTester.ts).

## The reader's guesses

They are in `reads/`, one file a deck. They must be made by someone, or a generative AI model, who has not seen the effects:

```bash
node scripts/read-sheets.mjs sheet OUT_DIR the-perimeter   # the cards, without the answers' directions
node scripts/read-sheets.mjs save answers.json             # store the guesses
```

The tester says when an answer has changed since it was read.

## Records

- [`baseline-2026-12-16.md`](baseline-2026-12-16.md): every released deck before any fixes, with what to fix.
- [`fixes.md`](fixes.md): each deck fixed since, before and after.
