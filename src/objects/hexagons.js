import { colorPallete } from "../config";
import { addToWord } from "./word";

// center tile pop
export const POP_GROW_TIME = 0.2;

// the tiles that fly in
const FLY_START = POP_GROW_TIME * 0.5; // when the first tile starts (0 = with the center pop)
const FLY_TIME = 0.4; // how long each flight takes
const FLY_STAGGER = 0.1; // delay between each tile starting

let tileNum = 0
let w = 0
let h = 0
let centerPos = 0

let todayLetters = []
const lettersReady = fetch("/api/letters")
    .then((res) => res.json())
    .then(({ letters }) => {
        todayLetters = letters;
    })
    // still draw the hexagons (blank) if the letters can't be loaded
    .catch((err) => console.error("couldn't load today's letters", err));

export async function addInitHoneycomb(k) {
    // tiles need their letters, so wait for the fetch
    await lettersReady;
    centerPos = k.vec2(k.width() / 2, 220)
    const centerHex = addHexagon(k, centerPos, 0);
    k.tween(0, 1, POP_GROW_TIME, (s) => centerHex.scale = k.vec2(s), k.easings.easeOutBack);

    w = centerHex.width
    h = centerHex.height
    centerPos = snapToPixels(k, centerPos, w, h);
    centerHex.pos = centerPos;
    // first 6 tiles
    for (let i = 0; i < 6; i++) {
       newTile(k)
    }
}

export function newTile(k) {
    const offset = getTileOffset(k, tileNum, w, h);
    const endPos = snapToPixels(k, centerPos.add(offset), w, h);
    const startPos = centerPos.add(offset.unit().scale(k.width()));
    const tile = addHexagon(k, startPos);
    flyIn(k, tile, endPos, FLY_START + (tileNum - 1) * FLY_STAGGER);
}

function getTileDirection(k, w, h) {
    return {
        up:        k.vec2(0, -h),
        upRight:   k.vec2(w * 0.75, -h / 2),
        downRight: k.vec2(w * 0.75, h / 2),
        down:      k.vec2(0, h),
        downLeft:  k.vec2(-w * 0.75, h / 2),
        upLeft:    k.vec2(-w * 0.75, -h / 2),
    };
}

// from the center tile, how much to move x / y for index
function getTileOffset(k, index, w, h) {
    const dir = getTileDirection(k, w, h);

    // ring 1: the 6 neighbours, clockwise from the top
    const ring1 = [dir.up, dir.upRight, dir.downRight, dir.down, dir.downLeft, dir.upLeft];

    // ring 2: anti-clockwise from left
    const ring2 = [
        dir.upLeft.add(dir.downLeft), // left
        dir.downLeft.scale(2),
        dir.downLeft.add(dir.down),
        dir.down.scale(2), // bottom
        dir.down.add(dir.downRight),
        dir.downRight.scale(2),
        dir.downRight.add(dir.upRight), // right
        dir.upRight.scale(2),
        dir.upRight.add(dir.up),
        dir.up.scale(2), // top
        dir.up.add(dir.upLeft),
        dir.upLeft.scale(2),
    ];

    return [k.vec2(0, 0), ...ring1, ...ring2][index];
}

function addHexagon(k, pos, scale = 1) {
    // each tile takes the next letter in today's shuffle
    const letter = todayLetters[tileNum] ?? "";
    tileNum++
    const hex = k.add([
        k.sprite("hexagon"),
        k.pos(pos),
        k.anchor("center"),
        k.scale(scale),
        k.opacity(0.70),
        k.area(),
        "hexagon",
        { letter, clicked: false },
    ]);
    const label = addLetter(k, hex, letter, colorPallete.darkBrown);

    hex.onClick(() => {
        if (hex.clicked) return;
        hex.clicked = true;
        k.tween(hex.opacity, 1, 0.1, (p) => hex.opacity = p, k.easings.easeOutBack);
        k.tween(k.vec2(1.2), k.vec2(1), 0.3, (s) => hex.scale = s, k.easings.easeOutElastic);
        addToWord(k, hex);
    })

    return hex;
}

export function addLetter(k, hex, letter, color) {
    // fake outline: copies of the letter shifted 1 pixel each way
    const outlines = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy]) => ({
        shift: k.vec2(dx, dy),
        obj: addLetterText(k, hex, letter, colorPallete.lightYellow),
    }));

    const label = addLetterText(k, hex, letter, color);
    // push label to relative center depending on letter w/h
    const spareX = (hex.width - label.width) / 2;
    const spareY = (hex.height - label.height) / 2;
    label.pos = k.vec2(Math.floor(spareX) - spareX, Math.ceil(spareY) - spareY);
    for (const { shift, obj } of outlines) {
        obj.pos = label.pos.add(shift);
    }
    return label
}

// one plain copy of the letter, used for both the outline copies and the real letter
function addLetterText(k, hex, letter, color) {
    return hex.add([
        k.text(letter, { size: 16, font: "yoster" }),
        k.pos(0, 0),
        k.anchor("center"),
        k.color(color),
    ]);
}

// moves a center position so the sprite's edges land on whole pixels
function snapToPixels(k, pos, w, h) {
    return k.vec2(
        Math.round(pos.x - w / 2) + w / 2,
        Math.round(pos.y - h / 2) + h / 2,
    );
}

function flyIn(k, obj, target, delay) {
    // hidden while waiting
    obj.hidden = true;
    k.wait(delay, () => {
        obj.hidden = false;
        k.tween(obj.pos, target, FLY_TIME, (p) => obj.pos = p, k.easings.easeOutBack);
    });
}
