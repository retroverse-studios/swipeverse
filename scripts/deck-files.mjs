/**
 * Finds the decks inside any file we keep them in: a deck, a reality with a
 * deck, or a catalog array of either. Used by test-decks.mjs and read-sheets.mjs.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const READS_DIR = join(ROOT, "quality", "reads");
const STORE = join(ROOT, "..", "swipeverse-store", "catalog");

export const slugOf = (name) => name.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const PLAIN = { Power: "Power", Wealth: "Wealth", People: "People", Knowledge: "Knowledge" };

/** What the app calls a starter deck's bars. The deck file has no names, so they come from constants.tsx. */
function bundledStatNames(file) {
    if (dirname(file) !== join(ROOT, "decks")) return undefined;
    const id = basename(file, ".json").replace(/^deck-/, "");
    const source = readFileSync(join(ROOT, "constants.tsx"), "utf8");
    const block = source.split(`id: '${id}'`)[1]?.match(/statNames: \{([^}]*)\}/)?.[1];
    if (!block) throw new Error(`No statNames for "${id}" in constants.tsx`);
    return Object.fromEntries([...block.matchAll(/(\w+): (['"])(.*?)\2/g)].map(m => [m[1], m[3]]));
}

/** Every deck in one file, as { name, slug, deck, statNames, file }. `name` is what the store calls it. */
export function decksIn(file) {
    const data = JSON.parse(readFileSync(file, "utf8"));
    return (Array.isArray(data) ? data : [data]).flatMap(entry => {
        const deck = entry.cards ? entry : entry.deck;
        if (!deck?.cards?.length) return [];
        const name = entry.name || deck.name || file;
        return [{ name, slug: slugOf(name), deck, statNames: entry.statNames ?? bundledStatNames(file) ?? PLAIN, file }];
    });
}

/** The bundled starter decks, and the store catalog when its repo sits next to this one. */
export function defaultFiles() {
    const bundled = readdirSync(join(ROOT, "decks"))
        .filter(f => f.endsWith(".json") && !f.startsWith("._")) // ignore macOS AppleDouble junk
        .map(f => join(ROOT, "decks", f));
    const store = ["decks.json", "realities.json"].map(f => join(STORE, f)).filter(existsSync);
    return [...bundled, ...store];
}

/** The blind guesses for a deck, or null if nobody has read it yet. */
export function readsFor(slug) {
    const file = join(READS_DIR, `${slug}.json`);
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}
