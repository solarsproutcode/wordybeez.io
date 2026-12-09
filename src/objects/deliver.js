import { colorPallete } from "../config";
import { addScroll, flyBee, squash } from "../helpers";
import { tilePoints } from "./hexagons";
import { increaseScore, recordWord } from "./score";
import { slideOutWord, lockWord } from "./word";
import { deliverEndsRound } from "./usePowerup";
import { isPopupOpen } from "./popup";
import { endRound } from "../scenes/game";

const TALLY_STAGGER = 0.25; // delay between each letter being counted
const BEE_LEAD_IN = 0.3; // time for the bee to fly in

export function addDeliverButton(k, wordHexes) {
    const deliver = addScroll(k, "Deliver to Queen", 70, { size: 16, font: "bitmgothic" }, [
        k.area(),
        "deliver",
        { wordHexes }, // for deliverOnTimeUp
    ]);
    deliver.onClick(() => {
        if (!isPopupOpen(k)) deliverWord(k, deliver, wordHexes);
    });
    return deliver
}

// time ran out: a word ready to deliver (its button is showing) is delivered anyway, and the
// round ends once it's counted. false if there's no such word
export function deliverOnTimeUp(k) {
    const deliver = k.get("deliver")[0];
    if (!deliver || deliver.delivered) return false;
    deliverWord(k, deliver, deliver.wordHexes, true);
    return true;
}

// counts the word: locks it, the bee tallies its points, it slides out, and the round ends (unless
// Double Dip keeps it going for a second word. not when time's up: the round's over either way)
function deliverWord(k, deliver, wordHexes, timeUp = false) {
    if (deliver.delivered) return; // only deliver once
    deliver.delivered = true;
    k.play("round");
    lockWord(k);
    // Double Dip's first word doesn't end the round, so its countdown keeps going
    const endsRound = deliverEndsRound(k) || timeUp;
    if (endsRound) k.destroyAll("countdown");
    // remember the word as it looks now (trapped tiles included) for the best word board
    recordWord(
        wordHexes.map((hex) => ({ letter: hex.letter, trapped: hex.sourceHex.trapped })),
        wordHexes.reduce((sum, hex) => sum + tilePoints(hex.sourceHex), 0),
    );
    squash(k, deliver);
    // disappear once done
    deliver.wait(0.3, () => deliver.destroy());
    tallyScore(k, wordHexes)
    k.wait(BEE_LEAD_IN + (wordHexes.length - 1) * TALLY_STAGGER + 0.6, () => {
        slideOutWord(k);
        if (endsRound) endRound(k);
    });
}

function tallyScore(k, wordHexes) {
    const bee = k.add([
        k.sprite("bee", { anim: "fly" }),
        k.pos(-10, wordHexes[0].sourceHex.pos.y),
        k.anchor("center"),
        k.timer(), // for flyBee
        k.z(2), // above the honeycomb tiles
    ]);
    // the bee visits each tile
    flyBee(k, bee, wordHexes[0].sourceHex.pos, BEE_LEAD_IN);

    wordHexes.forEach((hex, i) => {
        k.wait(BEE_LEAD_IN + i * TALLY_STAGGER, () => {
            const points = tilePoints(hex.sourceHex);
            addPlusPoints(k, hex, points);
            increaseScore(k, points);

            // head to the next letter
            const next = wordHexes[i + 1];
            if (next) {
                flyBee(k, bee, next.sourceHex.pos, TALLY_STAGGER);
            } else {
                flyBee(k, bee, k.vec2(k.width() + 10, hex.sourceHex.pos.y), 0.4, () => bee.destroy());
            }
        });
    });
}

function addPlusPoints(k, hex, points) {
    const plus = k.add([
        k.text(`+${points}`, { size: 12, font: "yoster" }),
        k.pos(hex.pos.x, hex.pos.y - hex.height * hex.scale.y / 2),
        k.anchor("center"),
        k.color(colorPallete.red),
        k.opacity(1),
    ]);
    k.tween(plus.pos.y, plus.pos.y - 12, 0.6, (y) => plus.pos.y = y, k.easings.easeOutQuad);
    k.tween(1, 0, 0.6, (o) => plus.opacity = o).onEnd(() => plus.destroy());
}
