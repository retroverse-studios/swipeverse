/**
 * Deck tester, from the command line. The tests are in services/deckTester.ts.
 *
 *   node scripts/test-decks.mjs [FILE ...] [--only SLUG,...] [--detail]
 *                               [--known FILE] [--markdown]
 *
 * A FILE is a deck, a reality, or a catalog of either. With none, it tests the
 * bundled decks and the store catalog next door.
 *
 *   --only      just these decks (a deck's slug is its name in lower-case-words)
 *   --detail    what to fix in each deck, and every card
 *   --known     JSON { "Deck name": "why it is allowed to fail" }
 *   --markdown  print the results as a Markdown page
 *
 * Exits 1 if a deck fails and is not in the known list, or is in the known list
 * and no longer fails, so the list can only shrink.
 */
import { readFileSync } from "node:fs";
import { decksIn, defaultFiles, readsFor } from "./deck-files.mjs";
import { testDeck, WAYS } from "../services/deckTester.ts";

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 && args.splice(i, 1).length > 0; };
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const detail = flag("--detail");
const markdown = flag("--markdown");
const known = JSON.parse(readFileSync(option("--known") ?? "/dev/null", "utf8") || "{}");
const only = option("--only")?.split(",");

const pct = (n) => n === undefined || Number.isNaN(n) ? "-" : `${(n * 100).toFixed(n > 0 && n < 0.1 ? 1 : 0)}%`;
const decks = (args.length ? args : defaultFiles()).flatMap(decksIn).filter(d => !only || only.includes(d.slug));
if (!decks.length) { console.error("No decks found."); process.exit(1); }
const results = decks.map(d => ({ ...d, report: testDeck(d.deck, { reads: readsFor(d.slug) }) }))
    .sort((a, b) => b.report.fails.length - a.report.fails.length || b.report.warnings.length - a.report.warnings.length);

const HEAD = ["Deck", "Random: easy", "standard", "hard", "One way", "Careful", "Reader", "Words", "Depends", "Idle", "Same next", "Result"];
const row = ({ name, report }) => {
    const [easy, standard, hard] = report.perDifficulty;
    const count = (kind) => standard.cards.filter(c => c.kind === kind).length;
    return [name, pct(easy.coin), pct(standard.coin), pct(hard.coin),
        WAYS.filter(w => standard.ways[w]).join(" ") || "none", pct(standard.careful), pct(standard.reader),
        report.words ? pct(report.words.right / report.words.total) : "-",
        `${count("depends")}/${standard.cards.length}`, String(count("idle")), `${report.sameNext}/${report.decisions}`,
        report.fails.length ? "FAIL" : report.warnings.length ? `${report.warnings.length} to look at` : "good"];
};
const rows = [HEAD, ...results.map(row)];
const total = (f) => results.reduce((sum, r) => sum + f(r.report), 0);
const ones = total(r => WAYS.filter(w => r.perDifficulty[1].ways[w]).length) / results.length / WAYS.length;
const summary = `${results.length} decks. At standard, random swiping wins ${pct(total(r => r.perDifficulty[1].coin) / results.length)} on average, and one-way swiping ${pct(ones)}.`;

if (markdown) {
    console.log(`${summary}\n`);
    rows.forEach((r, i) => { console.log(`| ${r.join(" | ")} |`); if (!i) console.log(`|${" --- |".repeat(r.length)}`); });
    for (const { name, report } of results) {
        if (!report.fails.length && !report.warnings.length) continue;
        console.log(`\n### ${name}\n`);
        for (const f of report.fails) console.log(`- **Must fix.** ${f}`);
        for (const w of report.warnings) console.log(`- ${w}`);
    }
} else {
    const widths = HEAD.map((_, i) => Math.min(34, Math.max(...rows.map(r => r[i].length))));
    for (const r of rows) console.log(r.map((c, i) => i ? c.padStart(widths[i]) : c.slice(0, 34).padEnd(widths[0])).join("  "));
    console.log(`\n${summary}`);
    for (const { name, deck, report } of results) {
        if (!detail && !report.fails.length) continue;
        console.log(`\n${name}`);
        for (const f of report.fails) console.log(`  FAIL  ${f}`);
        if (!detail) continue;
        for (const w of report.warnings) console.log(`  -     ${w}`);
        const standard = report.perDifficulty[1];
        console.log(`  Random losses (empty/full): ${Object.entries(standard.deaths).map(([s, [a, b]]) => `${s} ${pct(a)}/${pct(b)}`).join(", ")}. ${standard.cardsPerGame.toFixed(1)} cards a game.`);
        for (const c of standard.cards) {
            console.log(`  #${String(c.index + 1).padEnd(3)} ${c.kind.padEnd(8)} swing ${pct(c.swing).padStart(5)}  ${c.sameNext ? "same next" : "forks    "}  ${deck.cards[c.index].prompt.slice(0, 70)}`);
        }
        for (const m of report.words?.misread ?? []) console.log(`  misread #${m.card + 1} ${m.side === "leftChoice" ? "L" : "R"} "${m.text}": ${m.stats.join(", ")}`);
    }
}

const failing = results.filter(r => r.report.fails.length).map(r => r.name);
const fresh = failing.filter(n => !(n in known));
const mended = results.map(r => r.name).filter(n => n in known && !failing.includes(n));
if (Object.keys(known).length) console.error(`\n${failing.length - fresh.length} known to fail.`);
for (const n of mended) console.error(`"${n}" passes now: take it off the known list.`);
if (fresh.length) console.error(`\nFAILED: ${fresh.join(", ")}`);
process.exit(fresh.length || mended.length ? 1 : 0);
