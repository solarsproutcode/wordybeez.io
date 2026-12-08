import { POP_GROW_TIME, deselectTile } from "./hexagons";
import { addLetter } from "./tile";
import { addDeliverButton } from "./deliver";
import { isWordUsed } from "./score";
import { chosenPowerup, hasPowerup } from "./powerups";
import { todayRule } from "./letters";
import { addWoodBoard } from "../helpers";
import { checkWord as lookUpWord } from "./dictionary";

const WORD_Y = 120;
const MEANT_Y = 90; // the real word a Stik tu et / Comb Over word counts as: under Deliver
const WORD_MARGIN = 4; // space kept free at each screen edge
let wordHexes = [];
let delivered = false; // the word is being counted after Deliver: no changes until it slides out

// Deliver was pressed: the word stays as it is until it slides out, and its "Counts as" note goes
export function lockWord(k) {
    delivered = true;
    showMeantNote(k, null);
}

export function isWordLocked() {
    return delivered;
}

// adds a copy of the clicked hex to the end of the word
export function addToWord(k, sourceHex) {
    const letter = sourceHex.letter;
    const newHex = k.add([
        k.sprite("hexagon"),
        k.pos(k.width() / 2, WORD_Y),
        k.anchor("center"),
        k.scale(0), // starts invisible
        "wordHex",
        { letter, sourceHex }, 
    ]);
    addLetter(k, newHex, letter);
    wordHexes.push(newHex);
    arrangeWord(k, newHex);
    checkWord(k);
}

// how many times the tile is in the word: 0, 1, or 2 for a pollinated tile
export function countInWord(source) {
    return wordHexes.filter((hex) => hex.sourceHex === source).length;
}

// takes the tile's letter out of the word (both, if it's in twice) and deselects the tile
export function removeFromWord(k, source) {
    if (delivered) return; // it slides out with the word instead
    const copies = wordHexes.filter((hex) => hex.sourceHex === source);
    if (copies.length === 0) return; // tile isn't in the word
    for (const hex of copies) {
        wordHexes.splice(wordHexes.indexOf(hex), 1);
        hex.destroy();
    }

    deselectTile(k, source);

    arrangeWord(k);
    checkWord(k);
}

// after delivering: every letter slides off the left edge and its tile is deselected,
// so the next word starts fresh
export function slideOutWord(k) {
    for (const hex of wordHexes) {
        deselectTile(k, hex.sourceHex);
        const endX = hex.pos.x - k.width() - hex.width;
        k.tween(hex.pos.x, endX, 0.5, (x) => hex.pos.x = x, k.easings.easeInBack)
            .onEnd(() => hex.destroy());
    }
    wordHexes = [];
    delivered = false;
}

// is the word real (or allowed by a stick powerup, see dictionary.js), then today's rules
async function checkWord(k) {
    const getWord = () => wordHexes.map((hex) => hex.letter).join("");
    const word = getWord();
    if (word.length === 0) {
        k.destroyAll("deliver");
        showWordNote(k, null);
        showMeantNote(k, null);
        return;
    }

    // meant: the real word it counts as, if Stik tu et or Comb Over let it in
    const { valid, meant } = await lookUpWord(word, chosenPowerup?.id);
    // check if answer is still relevant
    if (word !== getWord()) return;
    // a real word can still break a rule, which says why in the deliver button's spot
    const problem = valid ? wordProblem(word) : null;
    showWordNote(k, problem);
    showMeantNote(k, valid ? meant : null);
    if (!valid || problem) {
        k.destroyAll("deliver");
    } else if (k.get("deliver").length === 0) {
        // only pop in if it isn't already showing from the last word
        addDeliverButton(k, wordHexes);
    }
}

// why a real word can't be delivered, or null if it can: delivered in an earlier round, or
// breaking today's rule (unless Pot of Gold / Golden Elixir lifts it)
function wordProblem(word) {
    const { rule, letter } = todayRule;
    if (isWordUsed(word)) return "Already delivered";
    if (rule === "banned" && !hasPowerup("potOfGold") && word.includes(letter)) return `No ${letter} today`;
    if (rule === "required" && !hasPowerup("goldenElixir") && !word.includes(letter)) return `Must use ${letter}`;
    return null;
}

// the note in the deliver button's spot, or none for null
function showWordNote(k, text) {
    showNote(k, "wordNote", 70, text, {});
}

// the real word the player's word counts as, e.g. Counts as "WORD" for "wurd", or none for null
function showMeantNote(k, meant) {
    showNote(k, "meantNote", MEANT_Y, meant ? `Counts as "${meant.toUpperCase()}"` : null, { size: 8 });
}

// a note tagged tag, or none for null. it only pops in when its text changes
function showNote(k, tag, y, text, textOptions) {
    const note = k.get(tag)[0];
    if (note?.note === text) return;
    note?.destroy();
    if (text) addWoodBoard(k, text, y, textOptions, [tag, { note: text }]);
}

// moves every letter to its spot, newHex pops in, the rest slide
function arrangeWord(k, newHex = null) {
    if (wordHexes.length === 0) return;
    const w = wordHexes[0].width;
    const h = wordHexes[0].height;

    const scale = getWordScale(k, w);
    wordHexes.forEach((hex, i) => {
        const spot = getWordSpot(k, i, w, h, scale);
        if (hex === newHex) {
            // the new letter appears at its spot and pops in
            hex.pos = spot;
            k.tween(0, scale, POP_GROW_TIME, (s) => hex.scale = k.vec2(s), k.easings.easeOutBack);
        } else {
            // letters already there slide to their new spot
            k.tween(hex.pos, spot, 0.15, (p) => hex.pos = p, k.easings.easeOutQuad);
            hex.scale = k.vec2(scale);
        }
    });
}

// how big each letter should be
function getWordScale(k, w) {
    // letters overlap, so each one after the first adds 3/4 of a width
    const wordWidth = w + (wordHexes.length - 1) * w * 0.75;
    const room = k.width() - WORD_MARGIN * 2;
    return Math.min(1, room / wordWidth);
}

function getWordSpot(k, i, w, h, scale) {
    // x: 3/4 of a tile apart, with the whole word centered on the screen
    const stepX = w * 0.75 * scale;
    const firstX = (k.width() / 2) - (((wordHexes.length - 1) * stepX) / 2);
    const x = firstX + i * stepX;

    // y: neighbours are half a tile apart vertically
    if (wordHexes.length === 1) return k.vec2(x, WORD_Y);
    const quarterTile = h / 4 * scale;
    const isLow = i % 2 === 0;
    const y = isLow ? WORD_Y + quarterTile : WORD_Y - quarterTile;

    return k.vec2(x, y);
}
