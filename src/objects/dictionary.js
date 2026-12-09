import { doubleMetaphone } from "double-metaphone";
import { distance } from "fastest-levenshtein";
import { search as searchUrbanDictionary } from "urban-dictionary-client";

// words, all worked out in the browser (our server is never asked): is a word real, or one the
// player's stick powerup lets in, and what a delivered word means
//   real words: the North American Scrabble dictionary (NWL), from the scrabble-dictionary package
//   which real words are common: the same package's 25,000 most used English words
//   Stir the Pot (slang): Urban Dictionary has an entry for it (urban-dictionary-client)
//   Stik tu et (sounds like a real word): double-metaphone's sound codes
//   Comb Over (one letter off a real word): fastest-levenshtein
//   definitions: the free dictionary api (dictionaryapi.dev), then Wiktionary for the rarer
//   Scrabble words it doesn't have (e.g. "lall"), fetched when a word's popup opens

const MAX_DEFINITION = 200; // characters of a definition shown
// a real word no dictionary has a meaning for (rare derived forms): never "No definition found"
const IN_WORD_LIST = { partOfSpeech: null, text: "A real Scrabble word, but no dictionary has its meaning yet" };
// endings taken off a derived word to find its base, when the base is in the Scrabble list:
// "facilenesses" → "facileness" → "facile", "removedly" → "removed"
const ENDINGS = [["nesses", "ness"], ["ness", ""], ["ly", ""], ["es", ""], ["s", ""]];

let lists = null; // { real: Set, commonPlace: Map } once loaded
let listsLoad = null;
let realWordsBySound = null; // made the first time Stik tu et needs it
const slangEntries = new Map(); // word → its Urban Dictionary entry (a promise), asked once each
const definitions = new Map(); // "word powerupId" → its definition (a promise), looked up once each

// the word lists are big (~2MB, ~0.5MB zipped), so they're a file of their own, not part of the
// game's first load. main.js starts this as the page opens; the title waits on it before a game.
// a failed load is tried again on the next call
export function loadDictionary() {
    listsLoad ??= Promise.all([
        import("scrabble-dictionary/en/twl.txt?raw"),
        import("scrabble-dictionary/en/frequency.txt?raw"),
    ]).then(([real, common]) => {
        lists = {
            real: new Set(wordsIn(real.default)),
            // each common word's place on the list, most used first (0 is "you")
            commonPlace: new Map(wordsIn(common.default).map((word, place) => [word, place])),
        };
    }).catch((err) => {
        listsLoad = null; // forget the failure, so the next call tries again
        throw err;
    });
    return listsLoad;
}

// is it a real word, or one the player's stick powerup lets in: { valid, meant }. meant is the
// real word a Stik tu et / Comb Over word counts as (shown to the player), otherwise null
export async function checkWord(word, powerupId) {
    await loadDictionary();
    word = word.toLowerCase();
    if (lists.real.has(word)) return { valid: true, meant: null };
    if (powerupId === "slang") return { valid: Boolean(await slangEntry(word)), meant: null };
    const meant = realWordItCountsAs(word, powerupId);
    return { valid: meant !== null, meant };
}

// a delivered word's definition, { partOfSpeech, text }, or null if there's none to be found.
// a word a stick powerup let in gets:
//   Stir the Pot: its Urban Dictionary definition (partOfSpeech "slang")
//   Stik tu et, Comb Over: the definition of the real word it counted as, with countsAs: that
//   word (the same one the game showed in its "Counts as" note)
export function defineWord(word, powerupId) {
    word = word.toLowerCase();
    const key = `${word} ${powerupId}`;
    if (!definitions.has(key)) definitions.set(key, lookUpWord(word, powerupId));
    return definitions.get(key);
}

async function lookUpWord(word, powerupId) {
    const definition = await dictionaryDefinition(word);
    await loadDictionary();
    if (definition) return definition;
    if (lists.real.has(word)) return realWordDefinition(word);
    if (powerupId === "slang") {
        const entry = await slangEntry(word);
        return entry ? { partOfSpeech: "slang", text: plainText(entry.definition) } : null;
    }
    const countsAs = realWordItCountsAs(word, powerupId);
    if (!countsAs) return null;
    return { countsAs, ...((await dictionaryDefinition(countsAs)) ?? (await realWordDefinition(countsAs))) };
}

// a real word neither dictionary has: its base word's definition (see ENDINGS), or IN_WORD_LIST
async function realWordDefinition(word) {
    return (await baseWordDefinition(word)) ?? IN_WORD_LIST;
}

// the definition of the word this one's derived from, going up to 2 endings back, or null
async function baseWordDefinition(word, endingsLeft = 2) {
    for (const [ending, replacement] of ENDINGS) {
        if (!word.endsWith(ending)) continue;
        const base = word.slice(0, -ending.length) + replacement;
        if (base.length < 2 || !lists.real.has(base)) continue;
        const definition = (await dictionaryDefinition(base))
            ?? (endingsLeft > 1 ? await baseWordDefinition(base, endingsLeft - 1) : null);
        if (definition) return definition;
    }
    return null;
}


// ---- the stick powerups ----

// the real word a Stik tu et ("phonetic") or Comb Over word counts as, or null
function realWordItCountsAs(word, powerupId) {
    if (powerupId === "phonetic") return realWordThatSoundsLike(word);
    if (powerupId === "combOver") return realWordOneLetterFrom(word);
    return null;
}

// Stir the Pot: this exact word's Urban Dictionary entry, or null. it also sends close matches,
// so only an entry for exactly this word counts. if it can't be reached, the word doesn't count
function slangEntry(word) {
    if (!slangEntries.has(word)) {
        slangEntries.set(word, searchUrbanDictionary(word)
            .then(({ list }) => list.find((entry) => entry.word.toLowerCase() === word) ?? null)
            .catch(() => null));
    }
    return slangEntries.get(word);
}

// Stik tu et: the real word a spelling sounds like, e.g. "wurd" (word), or null. sound codes skip
// most vowels, so on their own jumbles match too ("tunedrv" sounds like "dandruff"). so a spelling
// needs a vowel and 2+ consonants, and the real word has to be within half its length in letter
// changes ("sumthin" → "something" is 4 of 7, "tunedrv" → "dandruff" is 6 of 7)
function realWordThatSoundsLike(word) {
    const consonants = word.replace(/[aeiouy]/g, "").length;
    if (word.length < 3 || consonants === word.length || consonants < 2) return null;
    const bySound = soundsOfRealWords();
    const [primary, secondary] = doubleMetaphone(word);
    const maxChanges = Math.ceil(word.length / 2);
    const soundAlikes = [...(bySound.get(primary) ?? []), ...(bySound.get(secondary) ?? [])]
        .filter((real) => distance(word, real) <= maxChanges);
    return likeliestMeant(word, soundAlikes);
}

// real words of 3+ letters by how they sound: "FN" → fan, fine, phone, ... made once, the first
// time Stik tu et needs it (only its players pay for it)
function soundsOfRealWords() {
    if (realWordsBySound) return realWordsBySound;
    realWordsBySound = new Map();
    for (const word of lists.real) {
        if (word.length < 3) continue;
        const sound = doubleMetaphone(word)[0];
        if (!realWordsBySound.has(sound)) realWordsBySound.set(sound, []);
        realWordsBySound.get(sound).push(word);
    }
    return realWordsBySound;
}

// Comb Over: the real word with one letter changed, added or missing, e.g. "dag" (dog), "doge"
// (dog), "wrd" (word), or null. 3+ letters, so short words don't count by changing everything.
// every spelling one change away is made (~240 for 4 letters) and looked up
function realWordOneLetterFrom(word) {
    if (word.length < 3) return null;
    const nearby = [];
    for (let i = 0; i <= word.length; i++) {
        const before = word.slice(0, i);
        const after = word.slice(i);
        // the player's word has an extra letter here
        if (i < word.length) nearby.push(before + after.slice(1));
        for (const letter of "abcdefghijklmnopqrstuvwxyz") {
            // the player's word has a different letter here, or is missing one here
            if (i < word.length) nearby.push(before + letter + after.slice(1));
            nearby.push(before + letter + after);
        }
    }
    return likeliestMeant(word, nearby.filter((w) => lists.real.has(w)));
}

// which of these real words the player most likely meant: common words if there are any, then
// the fewest letters changed from theirs, then the most used. null if there are none
function likeliestMeant(word, realCandidates) {
    const common = realCandidates.filter((w) => lists.commonPlace.has(w));
    const pool = common.length > 0 ? common : realCandidates;
    const changes = (w) => distance(word, w);
    const place = (w) => lists.commonPlace.get(w) ?? lists.commonPlace.size; // uncommon: last
    pool.sort((a, b) => changes(a) - changes(b) || place(a) - place(b));
    return pool[0] ?? null;
}


// ---- definitions ----

// a word's first definition: { partOfSpeech, text }, or null if neither dictionary has one. both
// are asked at once (the free dictionary's preferred), so a word only Wiktionary has isn't slower
async function dictionaryDefinition(word) {
    const [free, wiktionary] = await Promise.all([freeDictionaryDefinition(word), wiktionaryDefinition(word)]);
    return free ?? wiktionary;
}

// the first definition from the free dictionary api, or null if it has none or doesn't answer
// within 3 seconds
async function freeDictionaryDefinition(word) {
    try {
        const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
        if (!res.ok) return null;
        const [first] = await res.json();
        const meaning = first?.meanings?.[0];
        const text = meaning?.definitions?.[0]?.definition;
        return text ? { partOfSpeech: meaning.partOfSpeech, text: plainText(text) } : null;
    } catch {
        return null;
    }
}

// the first definition from Wiktionary (free, no key; its text is CC BY-SA), or null if it has none
// or doesn't answer within 3 seconds. English first, then Scots (the Scrabble list has many Scots
// words, like "gaed": went), then any other language it's listed under. one that only says what
// it's a form of ("simple past of lall") is swapped for that word's own definition, when it has one
async function wiktionaryDefinition(word, followForm = true) {
    try {
        const url = `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
        if (!res.ok) return null;
        const byLanguage = await res.json();
        const languages = ["en", "sco", ...Object.keys(byLanguage).filter((l) => l !== "en" && l !== "sco")];
        for (const usage of languages.flatMap((language) => byLanguage[language] ?? [])) {
            if (usage.partOfSpeech === "Symbol") continue; // language codes and the like
            for (const { definition } of usage.definitions ?? []) {
                // each definition is html
                const html = new DOMParser().parseFromString(definition, "text/html");
                const text = plainText(html.body.textContent);
                // a "misspelling of" entry isn't what a Scrabble word means ("gae" isn't "gay")
                if (!text || /misspelling of/i.test(text)) continue;
                const formOf = html.querySelector(".form-of-definition-link a")?.textContent;
                const base = followForm && formOf ? await wiktionaryDefinition(formOf.toLowerCase(), false) : null;
                return base ?? { partOfSpeech: usage.partOfSpeech.toLowerCase(), text };
            }
        }
        return null;
    } catch {
        return null;
    }
}

// one line, without the [brackets] Urban Dictionary puts around its links, cut to fit a popup
function plainText(text) {
    return text.replace(/[[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_DEFINITION);
}

// one word per line, lowercase
function wordsIn(list) {
    return list.split("\n").filter(Boolean);
}
