import { colorPallete } from "../config";
import { POP_GROW_TIME, deselectTile } from "./hexagons";
import { addLetter } from "./tile";
import { addDeliverButton } from "./deliver";
import { isWordUsed } from "./score";
import { addTextBox, getJson } from "../helpers";

const WORD_Y = 120;
const WORD_MARGIN = 4; // space kept free at each screen edge
let wordHexes = [];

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

// removes the letter from the word and deselects the tile
export function removeFromWord(k, source) {
    const i = wordHexes.findIndex((hex) => hex.sourceHex === source);
    if (i === -1) return; // tile isn't in the word
    wordHexes.splice(i, 1)[0].destroy();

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
}

// asks the server if the word is real
async function checkWord(k) {
    const getWord = () => wordHexes.map((hex) => hex.letter).join("");
    const word = getWord();
    if (word.length === 0) {
        k.destroyAll("deliver");
        k.destroyAll("usedWord");
        return;
    }

    const { valid } = await getJson(`/api/word/${word}`);
    // check if answer is still relevant
    if (word !== getWord()) return;
    // a real word delivered in an earlier round can't be delivered again
    const used = valid && isWordUsed(word);
    if (!used) k.destroyAll("usedWord");
    if (used) {
        k.destroyAll("deliver");
        // in the deliver button's spot, popping in once while the word stays used
        if (k.get("usedWord").length === 0) {
            addTextBox(k, "Already delivered", 70, colorPallete.lightYellow, colorPallete.darkBrown, {}, ["usedWord"]);
        }
    } else if (!valid) {
        k.destroyAll("deliver");
    } else if (k.get("deliver").length === 0) {
        // only pop in if it isn't already showing from the last word
        addDeliverButton(k, wordHexes);
    }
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
