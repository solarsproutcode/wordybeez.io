import { colorPallete } from "../config";
import { addTextBox, slideOutLeft } from "../helpers";
import { addInitHoneycomb, newTile, waitForDiscard, FLY_START, FLY_STAGGER } from "../objects/hexagons";
import { addScore, getResult } from "../objects/score";
import { chosenPowerup } from "../objects/powerups";
import { removeFromWord } from "../objects/word";

let round = 1;
const LAST_ROUND = 5;
const ROUND_TIME = 30; // is seconds

export function game(k) {
    return k.scene("game", () => {
        round = 1;
        k.onLoad(() => {
            addInitHoneycomb(k);
            addRoundTimer(k);
            addScore(k);
        });
    })
}

// a word was delivered or time ran out
// discard untrapped tile
// last round: the game ends
export function endRound(k) {
    if (round >= LAST_ROUND) {
        gameOver(k);
        return;
    }
    const prompt = addTextBox(k, "Discard a tile", 70, colorPallete.lightYellow, colorPallete.darkBrown, { size: 16 });
    waitForDiscard(() => {
        prompt.destroy();
        startNextRound(k);
    });
}

// each round brings in as many new tiles as its number: round 2 brings 2, round 3 brings 3 etc.
function startNextRound(k) {
    round++;
    for (let i = 0; i < round; i++) {
        newTile(k, FLY_START + i * FLY_STAGGER);
    }
    addRoundTimer(k);
}

// everything slides out to the left, then on to the leaderboard with the result
function gameOver(k) {
    const result = { ...getResult(), powerup: chosenPowerup };
    k.wait(0.5, () => slideOutLeft(k, () => k.go("leaderboard", { result })));
}

// bottom right, counts down the round. delivering stops it (destroyed by its "timer" tag)
function addRoundTimer(k) {
    let secondsLeft = ROUND_TIME;
    const timer = addTextBox(k, String(secondsLeft), 300, colorPallete.lightYellow, colorPallete.darkBrown, { size: 16 }, [
        "timer"
    ]);
    // bottom right corner, 6px in from the edge
    timer.pos.x = k.width() - timer.width / 2 - 6;
    const label = timer.children[0];
    // once a second
    timer.loop(1, () => {
        secondsLeft--;
        label.text = String(secondsLeft);
        // the last few seconds go red, with a tick
        if (secondsLeft <= 5) {
            label.color = k.Color.fromHex(colorPallete.red);
            timer.tween(k.vec2(1.2), k.vec2(1), 0.3, (s) => timer.scale = s, k.easings.easeOutElastic);
        }
        if (secondsLeft === 0) {
            timer.destroy();
            timeUp(k);
        }
    });
}

// the round ends with no points
function timeUp(k) {
    for (const hex of k.get("hexagon").filter((hex) => hex.clicked)) {
        removeFromWord(k, hex);
    }
    endRound(k);
}
