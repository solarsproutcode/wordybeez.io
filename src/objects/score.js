import { colorPallete } from "../config";
import { addTextBox, squash } from "../helpers";

let score = 0;
let shownScore = 0; // the number currently on screen, catches up to the actual score
let scoreBox = null;
let countTween = null;
const words = []; // every word delivered: { points, tiles: [{ letter, trapped }] }

export function recordWord(tiles, points) {
    words.push({ points, tiles });
}

// was this word delivered in an earlier round
export function isWordUsed(word) {
    return words.some((w) => w.tiles.map((t) => t.letter).join("") === word);
}

// sent to the leaderboard. the best word is worked out from words where it's needed
export function getResult() {
    return { points: score, words };
}

export function increaseScore(k, add) {
    score += add;
    // count up from whatever is showing now, so quick increases chain smoothly
    countTween?.cancel();
    countTween = k.tween(shownScore, score, 0.3, (v) => setShownScore(Math.round(v)), k.easings.easeOutQuad);
    squash(k, scoreBox);
}

// a new game: its score starts at 0, with no words yet
export function addScore(k) {
    score = 0;
    words.length = 0;
    // upper right: centered 20px in from the right edge, room for a few digits
    scoreBox = addTextBox(k, String(score), 40, colorPallete.red, colorPallete.white, { size: 16 }, [
        k.outline(2, k.Color.fromHex(colorPallete.white)),
    ], 0, k.width() - 20)
    shownScore = score;
    return scoreBox
}

function setShownScore(value) {
    shownScore = value;
    const label = scoreBox.children[0]; // addTextBox puts the text inside the box
    label.text = String(value);
    // grow the box as the number gets more digits
    scoreBox.width = label.width + 8;
}
