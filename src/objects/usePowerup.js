import { addWoodBoard } from "../helpers";
import { chosenPowerup } from "./powerups";
import { pickTile, isPicking, cancelPick, pollinate, clearPollinated, changeLetter } from "./hexagons";
import { pickLetter, ALPHABET } from "./letterPicker";
import { isPopupOpen, showPowerup } from "./popup";
import { CORNER } from "./rule";

// the chosen powerup's icon waits in the game's bottom right corner. tapping it shows what it does.
// three are used by choice, so theirs also has a Use button, for once per game, during a round:
//   Full Bloom: pick a tile, then the letter it becomes for the rest of the game
//   Pollinate: pick 3 tiles that can each be used twice in a word, this round
//   Double Dip: delivering a word doesn't end this round, so a second word can score too
// the rest work on their own, so theirs just shows what it does

const TAP_TO_USE = ["fullBloom", "pollinate", "doubleDip"];
const POLLINATE_TILES = 3;
const PROMPT_Y = 92; // picking prompts: under the deliver button's spot, above the word
const ICON_INSET = 18; // the icon's center, from the screen's right edge

let used = false; // tapped this game
let doubleDipOn = false; // Double Dip was tapped this round, and its first word isn't in yet

export function addPowerupButton(k) {
    used = false;
    doubleDipOn = false;
    if (!chosenPowerup || !k.getSprite(chosenPowerup.name)) return;
    const icon = k.add([
        k.sprite(chosenPowerup.name),
        k.pos(k.width() - ICON_INSET, CORNER[1]), // level with the rule's badge
        k.anchor("center"),
        k.scale(0.4),
        k.opacity(1), // faded once spent
        k.area(),
    ]);
    icon.onClick(() => {
        if (isPicking() || isPopupOpen(k)) return; // not while a tile is being picked
        k.play(chosenPowerup.name); // its own sound
        showPowerup(k, chosenPowerup, useButton(k, icon));
    });
}

// the popup's button: Use, or greyed out saying why it can't be used right now. none for a
// powerup that works on its own
function useButton(k, icon) {
    if (!TAP_TO_USE.includes(chosenPowerup.id)) return null;
    if (used) return { label: "Used", onPress: null };
    // during a round: its countdown is running
    if (k.get("countdown").length === 0) return { label: "Use during a round", onPress: null };
    return { label: "Use", onPress: () => usePowerup(k, icon) };
}

function usePowerup(k, icon) {
    used = true;
    icon.opacity = 0.5; // spent
    if (chosenPowerup.id === "fullBloom") useFullBloom(k);
    if (chosenPowerup.id === "pollinate") usePollinate(k);
    if (chosenPowerup.id === "doubleDip") useDoubleDip(k);
}

// a word was just delivered: false if the round goes on for a second word (Double Dip)
export function deliverEndsRound(k) {
    if (!doubleDipOn) return true;
    doubleDipOn = false;
    k.destroyAll("powerupNote");
    return false;
}

// the round's over: what lasted for it ends, and an unfinished pick is dropped
export function endRoundPowerups(k) {
    doubleDipOn = false;
    clearPollinated(k);
    cancelPick();
    k.destroyAll("pickPrompt");
    k.destroyAll("powerupNote");
}

// pick a tile that isn't in the word, then its new letter
function useFullBloom(k) {
    const prompt = addPrompt(k, "Pick a tile to change");
    pickTile((hex) => {
        if (hex.clicked) return false;
        prompt.destroy();
        pickLetter(k, "Its new letter", ALPHABET).then((letter) => changeLetter(k, hex, letter));
        return true;
    });
}

// pick tiles that aren't in the word, one after another
function usePollinate(k) {
    const prompt = addPrompt(k, `Pick ${POLLINATE_TILES} tiles to pollinate`);
    let left = POLLINATE_TILES;
    const pickNext = () => pickTile((hex) => {
        if (hex.clicked || hex.pollinated) return false;
        pollinate(k, hex);
        left--;
        if (left > 0) pickNext();
        else prompt.destroy();
        return true;
    });
    pickNext();
}

// a note above the icon while it's on
function useDoubleDip(k) {
    doubleDipOn = true;
    addWoodBoard(k, "2 words", CORNER[1] - 24, { size: 8 }, ["powerupNote"], 0, k.width() - ICON_INSET);
}

function addPrompt(k, text) {
    return addWoodBoard(k, text, PROMPT_Y, {}, ["pickPrompt"]);
}
