import { colorPallete } from "../config";
import { addTextBox, addWoodBoard, slideOutLeft } from "../helpers";
import { addInitHoneycomb, newTile, waitForDiscard, FLY_START, FLY_STAGGER } from "../objects/hexagons";
import { addScore, getResult } from "../objects/score";
import { chosenPowerup, hasPowerup } from "../objects/powerups";
import { removeFromWord } from "../objects/word";
import { deliverOnTimeUp } from "../objects/deliver";
import { addPowerupButton, endRoundPowerups } from "../objects/usePowerup";
import { addRuleBadge } from "../objects/rule";

let round = 1;
const LAST_ROUND = 5;
const ROUND_TIME = 30; // is seconds
const DRUNK_ROUND_TIME = 15; // Drunk on Nectar's rounds

export function game(k) {
    return k.scene("game", () => {
        round = 1;
        k.onLoad(() => {
            addInitHoneycomb(k, extraStartingTiles());
            addRoundTimer(k);
            addScore(k);
            addRuleBadge(k);
            addPowerupButton(k);
        });
    })
}

// a word was delivered or time ran out
// discard untrapped tile
// last round: the game ends
export function endRound(k) {
    endRoundPowerups(k);
    if (round >= LAST_ROUND) {
        gameOver(k);
        return;
    }
    const prompt = addWoodBoard(k, "Discard a tile", 70, { size: 16 });
    waitForDiscard(k, () => {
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

// the score, timer, powerup and rule shrink away, then only the tiles slide out to the left (the
// background, header included, stays), then on to the leaderboard with the result
function gameOver(k) {
    // the powerup goes by its id: the leaderboard looks up its name and picture (powerupById)
    const result = { ...getResult(), powerup: chosenPowerup?.id ?? null };
    const leaving = k.get("*").filter((obj) =>
        obj.has("pos") && !obj.is("hexagon") && !obj.is("background"));
    for (const obj of leaving) {
        // scale, unlike opacity, takes the children (labels) along
        if (!obj.has("scale")) obj.use(k.scale(1));
        k.tween(obj.scale, k.vec2(0), 0.25, (s) => obj.scale = s, k.easings.easeInBack)
            .onEnd(() => obj.destroy());
    }
    k.wait(0.5, () => slideOutLeft(k, () => k.go("leaderboard", { result })));
}

// Nectar of the Gods starts with 1 more tile, Drunk on Nectar with 2
function extraStartingTiles() {
    if (hasPowerup("nectar")) return 1;
    if (hasPowerup("drunkNectar")) return 2;
    return 0;
}

// bottom left, counts down the round. delivering stops it (destroyed by its "countdown" tag. not
// "timer": kaplay tags everything that has its timer() component, like the score, as "timer" too)
function addRoundTimer(k) {
    let secondsLeft = hasPowerup("drunkNectar") ? DRUNK_ROUND_TIME : ROUND_TIME;
    // a little bush, like the title's Beegin
    const timer = addTextBox(k, String(secondsLeft), 300, colorPallete.green, colorPallete.white, { size: 16, font: "bitmgothic" }, [
        "countdown"
    ]);
    timer.width += 8;
    timer.height += 2;
    timer.radius = timer.height / 2;
    // bottom left corner, 6px in from the edge (a powerup's icon waits in the bottom right)
    timer.pos.x = timer.width / 2 + 6;
    const label = timer.children[0];
    // once a second
    timer.loop(1, () => {
        secondsLeft--;
        label.text = String(secondsLeft);
        // the last few seconds the bush goes red, with a tick
        if (secondsLeft <= 5) {
            timer.color = k.Color.fromHex(colorPallete.red);
            timer.tween(k.vec2(1.2), k.vec2(1), 0.3, (s) => timer.scale = s, k.easings.easeOutElastic);
        }
        if (secondsLeft === 0) {
            timer.destroy();
            timeUp(k);
        }
    });
}

// a word ready to deliver is counted (and ends the round itself). otherwise the round ends with
// no points
function timeUp(k) {
    if (deliverOnTimeUp(k)) return;
    for (const hex of k.get("hexagon").filter((hex) => hex.clicked)) {
        removeFromWord(k, hex);
    }
    endRound(k);
}
