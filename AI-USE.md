# How AI was used to make SwipeVerse

Some people would rather not play games made with AI. This page is here so they can decide with the facts in front of them.

## What generative AI models did

- Wrote most of the code: the game, its three looks, the deck editor, the store screen, the link to AI providers, and the scripts that make and test decks.
- Wrote the three starter decks: the cards, the answers, what each answer does, and the opening text.
- Made the card scenes, card backs and badges, from written prompts. Scripts, also written with AI help, turned the pictures into pixel art sets.
- Wrote the code that plays the sound effects.
- Wrote the automated tests and the deck tester. The tester's "reader" player uses guesses that models made from the words on the cards, without seeing what the answers do.
- Drafted the README, the other documents and the landing page.

Several different models were used over the life of the project.

## What I did

I had the idea for SwipeVerse, chose what it should do and how it should look, and directed the work. I picked the art from the candidates. I reviewed, edited and approved what is published. I make things with AI; I am not an expert game designer.

## What AI did not make

People wrote the tools SwipeVerse is built with, among them [React](https://react.dev/), [React Flow](https://reactflow.dev/), [Vite](https://vite.dev/) and [Tailwind CSS](https://tailwindcss.com/), and designed the fonts it uses: Orbitron, Exo 2, Cinzel, MedievalSharp, Press Start 2P and VT323.

Deciding a ruler's fate one swipe at a time, with four measures to keep off both ends, comes from [*Reigns*](https://www.devolverdigital.com/games/reigns), by Nerial.

## How the work is checked

- I check the work by playing it, and I have played the three starter decks. Their balance has since been adjusted using the deck tester. I do not review the code line by line; the automated checks below do that job.
- The [deck tester](quality/README.md) works through the positions a game can reach in every deck. It checks that the deck can be won and lost, that swiping at random or only one way is not a good plan, and that the best answer depends on how the game stands. Its results, good and bad, are in [`quality/`](quality/).
- Automated tests cover the rules that choose the next card, the repair of damaged decks, play links and the deck tester itself. They run before every release, with a type check and a code style check.

Mistakes may remain. If you find one, please [open an issue](https://github.com/retroverse-studios/swipeverse/issues) or send a pull request.

## When you play

The starter decks and the store decks are fixed, and no AI model runs when you play them. The game can also write new decks with a model you choose. That does nothing until you set up a provider. What it writes then goes straight to you, and nobody has reviewed it.

## The project history

Most commits carry a co-author line that names the model which helped. The earliest do not, and neither do a few later ones. Treat the whole of SwipeVerse as made with AI help.
