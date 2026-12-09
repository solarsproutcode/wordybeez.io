import { colorPallete } from "../config";
import { addToWord, removeFromWord, countInWord, isWordLocked } from "./word";
import { LETTER_POINTS, loadLetters, letterAt } from "./letters";
import { addLetter } from "./tile";
import { isLetterPickerOpen } from "./letterPicker";
import { isPopupOpen } from "./popup";
import { markIfBanned } from "./rule";

// center tile pop
export const POP_GROW_TIME = 0.2;
// tiles are faded until selected for the word
const TILE_OPACITY = 0.7;

// the tiles that fly in
export const FLY_START = POP_GROW_TIME * 0.5; // when the first tile starts (0 = with the center pop)
const FLY_TIME = 0.4; // how long each flight takes
export const FLY_STAGGER = 0.1; // delay between each tile starting

// the board. reset at the start of each game (addInitHoneycomb)
let tileNum = 0; // how many tiles so far: each takes the next of today's letters
let nextSlot = 1; // the next slot going round the circle
let onTilePick = null; // set while waiting for a tile pick (a discard, or a powerup's): the next tile click goes to it
// a tile's size and the center tile's position, known once the first tile is made
let w = 0;
let h = 0;
let centerPos = null;


// ---- the board's slots ----
//
//             16
//         17      15
//     18       1      14
//          6      2
//      7       0      13
//          5      3
//      8       4      12
//          9      11
//             10
//
// 0 is the center, 1-6 ring 1 clockwise from the top, 7-18 ring 2 anti-clockwise from the left.
// each slot as [column, row] on the hex grid, so positions and neighbours can be worked out
const SLOTS = [
    [0, 0],
    [0, -1], [1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0],
    [-2, 1], [-2, 2], [-1, 2], [0, 2], [1, 1], [2, 0],
    [2, -1], [2, -2], [1, -2], [0, -2], [-1, -1], [-2, 0],
];
// one step to each of a tile's 6 neighbours, in [column, row]
const STEPS = [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0]];

// the slot at [column, row], or -1 if that's off the board
const slotAt = (col, row) => SLOTS.findIndex(([c, r]) => c === col && r === row);

// pixels from the center tile to a slot: columns are 3/4 of a tile apart,
// and each column to the right sits half a tile lower
function getTileOffset(k, slot) {
    const [col, row] = SLOTS[slot];
    return k.vec2(col * w * 0.75, (row + col / 2) * h);
}

// the slots between a slot and the center, innermost first. only ring 2's corners have
// a ring 1 slot exactly halfway in
function innerSlots(slot) {
    if (slot === 0) return [];
    const [col, row] = SLOTS[slot];
    const half = slotAt(col / 2, row / 2);
    return half > 0 ? [0, half] : [0];
}

// moves a center position so the tile's edges land on whole pixels
function snapToPixels(k, pos) {
    return k.vec2(
        Math.round(pos.x - w / 2) + w / 2,
        Math.round(pos.y - h / 2) + h / 2,
    );
}


// ---- building the board ----

// extraTiles: more starting tiles than the usual 6 (Nectar of the Gods, Drunk on Nectar)
export async function addInitHoneycomb(k, extraTiles = 0) {
    tileNum = 0;
    nextSlot = 1;
    onTilePick = null;
    await loadLetters(); // already in: the title only starts the game once they are
    centerPos = k.vec2(k.width() / 2, 220);
    const centerHex = addHexagon(k, centerPos, 0);
    centerHex.slot = 0;
    k.tween(0, 1, POP_GROW_TIME, (s) => centerHex.scale = k.vec2(s), k.easings.easeOutBack);

    w = centerHex.width;
    h = centerHex.height;
    centerPos = snapToPixels(k, centerPos);
    centerHex.pos = centerPos;
    // first 6 tiles, plus any extra
    for (let i = 0; i < 6 + extraTiles; i++) {
        newTile(k, FLY_START + (i + 1) * FLY_STAGGER);
    }
}

// flies a tile into the next slot going round the circle. if a discard left a hole
// further in on that line, the tile goes all the way in to fill it instead
export function newTile(k, delay = FLY_START) {
    const taken = k.get("hexagon").map((hex) => hex.slot);
    if (taken.length >= SLOTS.length) return; // the board is full
    // skip filled slots, unless there's a hole further in on their line
    while (taken.includes(nextSlot) && innerSlots(nextSlot).every((s) => taken.includes(s))) {
        stepSlot();
    }
    const hole = innerSlots(nextSlot).find((s) => !taken.includes(s));
    const pathOffset = getTileOffset(k, nextSlot);
    // the circle only moves on once its own slot is filled
    const slot = hole ?? nextSlot;
    if (hole === undefined) stepSlot();

    const endPos = snapToPixels(k, centerPos.add(getTileOffset(k, slot)));
    // comes in from outside the circle's slot, even when heading further in
    const startPos = centerPos.add(pathOffset.unit().scale(k.width()));
    const tile = addHexagon(k, startPos);
    tile.slot = slot;
    flyIn(k, tile, endPos, delay);
}

// moves round the circle; after the last ring 2 slot, loops back to ring 2's first
function stepSlot() {
    nextSlot = nextSlot === 18 ? 7 : nextSlot + 1;
}

// hidden until delay, then flies to target. landing may trap its neighbours
function flyIn(k, obj, target, delay) {
    obj.hidden = true;
    k.wait(delay, () => {
        obj.hidden = false;
        k.tween(obj.pos, target, FLY_TIME, (p) => obj.pos = p, k.easings.easeOutBack)
            .onEnd(() => updateTrapped(k));
    });
}


// ---- picking a tile ----

// the next tile click goes to onPick(hex) instead of spelling. onPick returns true to take that
// tile, or false to refuse it and keep waiting
export function pickTile(onPick) {
    onTilePick = onPick;
}

export function isPicking() {
    return onTilePick !== null;
}

// stops waiting for a pick, e.g. when the round ends before one was made
export function cancelPick() {
    onTilePick = null;
}

// the next tile clicked that isn't trapped is discarded, then onDone is called
export function waitForDiscard(k, onDone) {
    pickTile((hex) => {
        if (isTrapped(k, hex)) return false;
        discardTile(k, hex, onDone);
        return true;
    });
}

// shrinks the tile away, the reverse of the center pop
function discardTile(k, hex, onDone) {
    k.tween(hex.scale, k.vec2(0), POP_GROW_TIME, (s) => hex.scale = s, k.easings.easeInBack)
        .onEnd(() => {
            hex.destroy();
            updateTrapped(k); // its neighbours may not be trapped anymore
            onDone();
        });
}


// ---- trapped tiles ----

// trapped = all 6 neighbour spots are on the board and have a tile. ring 2 tiles never
// are: some of their neighbour spots are off the board
function isTrapped(k, hex) {
    const taken = k.get("hexagon").map((tile) => tile.slot);
    const [col, row] = SLOTS[hex.slot];
    return STEPS.every(([dCol, dRow]) => taken.includes(slotAt(col + dCol, row + dRow)));
}

// trapped tiles turn red (the hexagon2 sprite) and are worth more
function updateTrapped(k) {
    for (const hex of k.get("hexagon")) {
        const trapped = isTrapped(k, hex);
        if (hex.trapped === trapped) continue;
        hex.trapped = trapped;
        hex.use(k.sprite(trapped ? "hexagon2" : "hexagon"));
        hex.pointsLabel.text = String(tilePoints(hex));
        hex.pointsLabel.color = k.Color.fromHex(trapped ? colorPallete.darkBrown : colorPallete.red);
    }
}

// letter's points, trapped tiles are worth 10 more
export function tilePoints(hex) {
    return (LETTER_POINTS[hex.letter] ?? 0) + (hex.trapped ? 10 : 0);
}

// ---- one tile ----

function addHexagon(k, pos, scale = 1) {
    const letter = letterAt(tileNum);
    tileNum++;
    const hex = k.add([
        k.sprite("hexagon"),
        k.pos(pos),
        k.anchor("center"),
        k.scale(scale),
        k.opacity(TILE_OPACITY),
        k.area(),
        "hexagon",
        { letter, clicked: false, trapped: false, pollinated: false },
    ]);
    // hexagon-shaped hitbox, so a click on a corner doesn't also hit the neighbour
    const hw = hex.width / 2;
    const hh = hex.height / 2;
    hex.area.shape = new k.Polygon([
        k.vec2(-hw / 2, -hh), k.vec2(hw / 2, -hh), k.vec2(hw, 0),
        k.vec2(hw / 2, hh), k.vec2(-hw / 2, hh), k.vec2(-hw, 0),
    ]);
    addLetter(k, hex, letter);
    markIfBanned(k, hex);
    // small point value in the lower right corner, right-anchored so two digits fit. red on the
    // yellow tile (dark brown once it's trapped and red, see updateTrapped)
    hex.pointsLabel = hex.add([
        k.text(String(tilePoints(hex)), { size: 8, font: "yoster" }),
        k.pos(9, 8),
        k.anchor("right"),
        k.color(colorPallete.red),
    ]);

    hex.onClick(() => {
        if (isLetterPickerOpen(k) || isPopupOpen(k)) return; // something's open over the board
        if (onTilePick) {
            const pick = onTilePick;
            onTilePick = null;
            if (pick(hex)) k.play("tile");
            else onTilePick = pick; // refused: keep waiting
            return;
        }
        if (isWordLocked()) return; // the last word is still being counted
        k.play("tile");
        // clicking a selected tile again deselects it. a pollinated tile can go in the word
        // twice first
        const canAddAgain = hex.pollinated && countInWord(hex) < 2;
        if (hex.clicked && !canAddAgain) {
            removeFromWord(k, hex);
            return;
        }
        hex.clicked = true;
        k.tween(hex.opacity, 1, 0.1, (p) => hex.opacity = p, k.easings.easeOutBack);
        k.tween(k.vec2(1.2), k.vec2(1), 0.3, (s) => hex.scale = s, k.easings.easeOutElastic);
        addToWord(k, hex);
    });

    return hex;
}

// ---- powerups on a tile ----

// Pollinate: the tile can be used twice in a word this round, marked "x2" in its top left
export function pollinate(k, hex) {
    hex.pollinated = true;
    hex.add([
        k.text("x2", { size: 8, font: "yoster" }),
        k.pos(-9, -8),
        k.anchor("left"),
        k.color(colorPallete.lightYellow),
        "pollen",
    ]);
}

// the round's over: pollinated tiles go back to one use
export function clearPollinated(k) {
    for (const hex of k.get("hexagon")) {
        hex.pollinated = false;
        for (const mark of hex.get("pollen")) mark.destroy();
    }
}

// Full Bloom: the tile's letter (and its points) change for the rest of the game
export function changeLetter(k, hex, letter) {
    hex.letter = letter;
    for (const text of hex.get("letter")) text.destroy();
    addLetter(k, hex, letter);
    markIfBanned(k, hex);
    hex.pointsLabel.text = String(tilePoints(hex));
}

// back to unselected (no longer in the word): faded again
export function deselectTile(k, hex) {
    hex.clicked = false;
    k.tween(hex.opacity, TILE_OPACITY, 0.1, (p) => hex.opacity = p, k.easings.easeOutQuad);
}
