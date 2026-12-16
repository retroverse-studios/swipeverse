/**
 * Blind reading sheets for the tester's "reader" player.
 *
 *   node scripts/read-sheets.mjs sheet OUT_DIR [deck-slug ...]
 *       Writes one sheet a deck: the cards, the answers and which bars each
 *       answer moves, but not which way. Give them to someone (or a model)
 *       who has not seen the effects.
 *
 *   node scripts/read-sheets.mjs save ANSWERS.json [...]
 *       Stores the guesses in quality/reads/. ANSWERS.json holds
 *       { "deck-slug": { "0L": "+-", "0R": "-+" } }: one sign for each bar, in
 *       the order the sheet lists them; "?" where the words give no clue.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decksIn, defaultFiles, READS_DIR } from "./deck-files.mjs";

const STATS = ["Power", "Wealth", "People", "Knowledge"];
const SIDES = [["L", "leftChoice"], ["R", "rightChoice"]];
const moved = (choice) => STATS.filter(s => choice.effects?.[s]);
const all = defaultFiles().flatMap(decksIn);
const [mode, ...args] = process.argv.slice(2);

if (mode === "sheet") {
    const [out, ...slugs] = args;
    mkdirSync(out, { recursive: true });
    for (const { name, slug, deck, statNames } of all) {
        if (slugs.length && !slugs.includes(slug)) continue;
        const lines = [`DECK ${slug}`, name, deck.description ?? "", ""];
        deck.cards.forEach((card, i) => {
            lines.push(`[${i}] ${card.prompt}`);
            for (const [letter, side] of SIDES) {
                const stats = moved(card[side]).map(s => statNames[s]);
                if (stats.length) lines.push(`  ${i}${letter} "${card[side].text}" moves: ${stats.join(", ")}`);
            }
        });
        writeFileSync(join(out, `${slug}.txt`), lines.join("\n") + "\n");
    }
} else if (mode === "save") {
    mkdirSync(READS_DIR, { recursive: true });
    for (const file of args) {
        for (const [slug, answers] of Object.entries(JSON.parse(readFileSync(file, "utf8")))) {
            const entry = all.find(d => d.slug === slug);
            if (!entry) { console.error(`${slug}: no such deck`); process.exitCode = 1; continue; }
            const guesses = {};
            entry.deck.cards.forEach((card, i) => {
                for (const [letter, side] of SIDES) {
                    const stats = moved(card[side]);
                    const signs = answers[`${i}${letter}`] ?? "";
                    if (!stats.length) continue;
                    if (signs.length !== stats.length || /[^-+?]/.test(signs)) {
                        console.error(`${slug} ${i}${letter}: wanted ${stats.length} signs, got "${signs}"`);
                        process.exitCode = 1;
                        continue;
                    }
                    guesses[`${i}${letter}`] = { text: card[side].text, ...Object.fromEntries(stats.map((s, n) => [s, signs[n]])) };
                }
            });
            writeFileSync(join(READS_DIR, `${slug}.json`), JSON.stringify(guesses, null, 1) + "\n");
        }
    }
} else {
    console.error("Usage: read-sheets.mjs sheet OUT_DIR [slug ...] | save ANSWERS.json ...");
    process.exit(1);
}
