import { colorPallete } from "../config";
import { defineWord } from "./dictionary";
import { addTextBox, addRedTag, addWoodBoard, squash } from "../helpers";
import { addWordTiles } from "./tile";
import { isPopupOpen, showDefinition, showPowerup } from "./popup";
import { POWERUP_NAMES, powerupById } from "./powerups";

// the leaderboard cupboard's three shelves:
//   top: your score
//   2nd: most points
//   3rd: best word

// the cupboard
const BOX_X = 26;
const BOX_W = 127;
const SHELVES = {
    top: [6, 68], // your score
    points: [94, 145], // shelf 2: most points
    word: [169, 218], // shelf 3: best word
};
const WALL_TOP = 2;
const TAG_X = 2; // a shelf's hanging title tag

// the powerup
const ITEM_X = 13;
const ITEM_HOVER = 2; // it floats this far above the plank
const ITEM_SCALE = 0.65;
const ITEM_SINK = 14; // how far below the back wall the plank's front edge is

// the place board on the plank
const BOARD_RIGHT = 144; // its right edge
const ROLL_W = 5; // the scroll's rolled ends, half of each outside its edge
const BOARD_W = 62;
const BOARD_H = 16;
const POINTS_TAG_SIZE = 6; // the points tag's text
const ARROW_GAP = 6; // from the board's edge to its arrow's center

// the words on the back wall
const WORDS_LEFT = 4; // space between the item and the words
const WORD_TILE_SCALE = 0.5; // biggest the word tiles get, shrinks for long words

// your score's buttons to the shelves below
const JUMP_SIZE = 6;

// changing place or word
const SLIDE_TIME = 0.15; // the new one slides in from the side it came from
const PLACE_SLIDE = 16; // how far a new place slides in from
const WORD_SLIDE = 12; // how far a new word slides in from
const DIM = 0.4; // an arrow's opacity when there's nothing more that way


// ---- the three shelves ----

// adds everything on the shelves to root
export function addShelves(k, root, points, word, me, cupboardY) {
    // a compartment's back wall, in screen y
    const shelf = ([top, bottom]) => [cupboardY + top, cupboardY + bottom];
    const titles = ["Most Points", "Best Word"];
    const tagWidth = Math.max(...titles.map((t) => k.formatText({ text: t, size: 8, font: "yoster" }).width + 8));
    const widestItem = Math.max(...POWERUP_NAMES.map((name) => k.getSprite(name)?.data.width ?? 0));
    const wordsLeft = Math.max(TAG_X + tagWidth - BOX_X + 3, ITEM_X + widestItem * ITEM_SCALE / 2) + WORDS_LEFT;
    const pointsShelf = addShelf(k, root, titles[0], points, shelf(SHELVES.points), {
        getPoints: (entry) => entry.points,
        getWords: (entry) => bestFirst(entry.words), // up to 5, one per round
        wordsLeft,
    });
    const wordShelf = addShelf(k, root, titles[1], word, shelf(SHELVES.word), {
        getPoints: (entry) => bestWord(entry).points,
        getWords: (entry) => [bestWord(entry)],
        wordsLeft,
    });
    // its buttons jump those shelves back to your entry
    addYourScore(k, root, me, { points, word, pointsShelf, wordShelf }, shelf(SHELVES.top));
}

// one entry at a time on a shelf
function addShelf(k, root, title, board, [shelfTop, shelfBottom], { getPoints, getWords, wordsLeft }) {
    // opens on #1. your score's button jumps to your own place (myIndex, -1 if you're not on the board)
    const myIndex = board.top.findIndex((entry) => entry.me);
    let index = 0;
    // the shown entry's powerup and words, rebuilt on each change of place
    let card = null;

    // the shelf's title hangs at the cupboard's left edge. tapping it goes back to #1
    const titleTag = addHangingTag(k, root, title, shelfTop);
    titleTag.pos.x = TAG_X + titleTag.width / 2;
    titleTag.use(k.area());
    titleTag.onClick(() => {
        if (isPopupOpen(k) || board.top.length === 0) return;
        k.play("knock");
        showPlace(0);
    });
    // the board stands on the plank, like the item, with arrows either side
    const height = shelfBottom - shelfTop;
    const boardTop = height + ITEM_SINK - BOARD_H;
    const placeBoard = addPlaceBoard(k, root, shelfTop + boardTop);
    const arrows = addArrowPair(k, root, shelfTop + boardTop + BOARD_H / 2, (dir) => page(dir));
    arrows.right.pos.x = BOARD_RIGHT + ROLL_W / 2 + ARROW_GAP;

    const build = (slideFrom = 0) => {
        card?.destroy();
        card = root.add([k.pos(BOX_X, shelfTop)]);
        const entry = board.top[index];
        placeBoard.show(entry, entry && getPoints(entry));
        // the board's width changes with the name, so the left arrow follows its left edge
        arrows.left.pos.x = BOARD_RIGHT - placeBoard.width - ROLL_W / 2 - ARROW_GAP;
        arrows.update(index, board.top.length);
        arrows.hide(!entry);
        if (!entry) return;
        addItem(k, card, entry, height);
        // the words use the back wall from its top down to just above the board's points tag,
        // which pokes up over the board's top edge
        const wordsBottom = boardTop - placeBoard.pointsTag.overhang - 2;
        addWordStepper(k, card, getWords(entry), entry.powerup, wordsLeft, BOX_W - 2, WALL_TOP, wordsBottom);
        if (slideFrom) {
            k.tween(BOX_X + slideFrom, BOX_X, SLIDE_TIME, (x) => card.pos.x = x, k.easings.easeOutQuad);
        }
    };
    const page = (dir) => {
        const next = k.clamp(index + dir, 0, board.top.length - 1);
        if (next === index) return;
        index = next;
        build(dir * PLACE_SLIDE);
    };
    build();

    // jumps to a place (sliding in from its side), with a hop of the board to draw the eye
    const showPlace = (place) => {
        if (place !== index) {
            const dir = Math.sign(place - index);
            index = place;
            build(dir * PLACE_SLIDE);
        }
        const y = shelfTop + boardTop;
        k.tween(y - 5, y, 0.4, (v) => placeBoard.pos.y = v, k.easings.easeOutBounce);
    };
    // back to your own entry (from your score's button). false if you're not in this board's top 100
    const showMe = () => {
        if (myIndex === -1) return false;
        showPlace(myIndex);
        return true;
    };
    return { showMe, canShowMe: myIndex !== -1 };
}

// top compartment, a trophy shelf: your name and total at the top
function addYourScore(k, root, me, { points, word, pointsShelf, wordShelf }, [shelfTop, shelfBottom]) {
    const height = shelfBottom - shelfTop;
    const card = root.add([k.pos(BOX_X, shelfTop)]);
    // a board fixed on the back wall at the top right: light, or red with white letters
    const addWallBoard = (text, size, red = false) => {
        const board = red
            ? addRedTag(k, card, text, size)
            : addTextBox(k, text, 0, colorPallete.lightYellow, colorPallete.darkBrown, { size }, [
                k.outline(1, k.Color.fromHex(colorPallete.brown)),
            ], 1, 0, card);
        board.pos = k.vec2(BOX_W - 2 - board.width / 2, WALL_TOP + board.height / 2);
        return board;
    };
    if (!me) {
        addWallBoard("No score yet", 8);
        return;
    }

    // your name, honey colored like the Share button (in the usual font), fixed flat on the back
    // wall at the top left (it doesn't swing)
    const nameTag = addTextBox(k, me.name, 0, colorPallete.yellow, colorPallete.brown, { size: 8 }, [
        k.outline(1, k.Color.fromHex(colorPallete.brown)),
    ], 1, 0, card);
    nameTag.pos = k.vec2(2 + nameTag.width / 2, WALL_TOP + nameTag.height / 2);
    // your total, the headline, with the jump buttons under it
    const totalBoard = addWallBoard(`${me.points} pts`, 12, true);
    const buttonsBottom = addJumpButtons(k, card, WALL_TOP + totalBoard.height + 3, [
        ["Best Word", word, wordShelf],
        ["Most Points", points, pointsShelf],
    ]);

    // the powerup you picked, on the plank like the other shelves'
    const item = addItem(k, card, me, height);
    // all your words, your best first, between the item and the right wall, under the buttons
    const wordsLeft = (item ? ITEM_X + item.width * ITEM_SCALE / 2 : 0) + WORDS_LEFT;
    addWordStepper(k, card, bestFirst(me.words), me.powerup, wordsLeft, BOX_W - 2, buttonsBottom + 2, height + ITEM_SINK);
}

// a row of small buttons shows your place on a shelf below
function addJumpButtons(k, card, top, buttons) {
    // place out of everyone who played today
    const place = (board) => `${board.place ? placeLabel(board.place) : "-"}/${board.total}`;
    let right = BOX_W - 2;
    let bottom = top;
    for (const [title, board, shelf] of buttons) {
        // a piece of light wood
        const button = addWoodBoard(k, `${title}\n${place(board)}`, 0, { size: JUMP_SIZE }, [
            k.area(),
            k.opacity(shelf.canShowMe ? 1 : 0.5), // dimmed when you're not in its top 100
        ], 1, 0, card, "light");
        // snug, so the row stays clear of a tall powerup below at the left
        button.width = button.children[0].width + 4;
        button.pos = k.vec2(right - button.width / 2, top + button.height / 2);
        right -= button.width + 3;
        bottom = Math.max(bottom, top + button.height);
        button.onClick(() => {
            if (isPopupOpen(k) || !shelf.showMe()) return;
            k.play("knock");
            squash(k, button);
        });
    }
    return bottom;
}

// a place as shown on a board: "#1" for first, which yoster draws as a star, then plain "2", "3"...
function placeLabel(place) {
    return place === 1 ? "#1" : String(place);
}

// highest scoring first, without reordering the saved list
function bestFirst(words) {
    return [...(words ?? [])].sort((a, b) => b.points - a.points);
}

// an entry's highest scoring word (the best word board is ranked by it)
function bestWord(entry) {
    return bestFirst(entry.words)[0] ?? { points: 0, tiles: [] };
}


// ---- the pieces on a shelf ----

// the board on the plank
function addPlaceBoard(k, root, y) {
    // cast a shadow down and to the right
    const shadow = root.add([
        k.rect(0, 0, { radius: 2 }),
        k.pos(0, 0),
        k.color(colorPallete.darkBrown),
        k.opacity(0.35),
    ]);
    // an unrolled scroll, like the title's descriptions: parchment with a rolled end each side
    const placeBoard = root.add([
        k.rect(BOARD_W, BOARD_H, { radius: 2 }),
        k.pos(BOARD_RIGHT - BOARD_W, y),
        k.color(colorPallete.lightBrown),
        k.outline(2, k.Color.fromHex(colorPallete.brown)),
    ]);
    const addRoll = () => placeBoard.add([
        k.rect(ROLL_W, BOARD_H + 6, { radius: 2 }),
        k.pos(0, BOARD_H / 2),
        k.anchor("center"),
        k.color(colorPallete.hazel),
        k.outline(1, k.Color.fromHex(colorPallete.brown)),
    ]);
    const rolls = [addRoll(), addRoll()];
    // the shadow keeps up as the board resizes for a name or hops
    shadow.onUpdate(() => {
        shadow.width = placeBoard.width;
        shadow.height = placeBoard.height;
        shadow.pos = placeBoard.pos.add(3, 3);
    });
    const addText = () => placeBoard.add([
        k.text("", { size: 8, font: "yoster" }),
        k.pos(0, BOARD_H / 2 + 1.5), // a little below the middle, clear of the points tag
        k.anchor("left"),
        k.color(colorPallete.darkBrown),
    ]);
    const placeText = addText();
    const nameText = addText();
    const gap = 4; // between place and name
    const pointsTag = addPointsTag(k, placeBoard);
    placeBoard.pointsTag = pointsTag;
    placeBoard.show = (entry, points) => {
        placeText.text = entry ? placeLabel(entry.place) : "";
        // your own name is red
        nameText.text = entry ? entry.name : "Bee gone";
        nameText.color = k.Color.fromHex(entry?.me ? colorPallete.red : colorPallete.darkBrown);
        pointsTag.hidden = !entry;
        if (entry) pointsTag.setPoints(points);
        const lineW = (entry ? placeText.width + gap : 0) + nameText.width;
        // a steady width
        placeBoard.width = Math.max(BOARD_W, lineW + 8, pointsTag.width + 6);
        placeBoard.pos.x = BOARD_RIGHT - placeBoard.width;
        rolls[1].pos.x = placeBoard.width; // the right roll follows the right edge
        // the line centered on the board
        placeText.pos.x = (placeBoard.width - lineW) / 2;
        nameText.pos.x = placeText.pos.x + (entry ? placeText.width + gap : 0);
    };
    return placeBoard;
}

// small red tag at angle
function addPointsTag(k, board) {
    const tag = addRedTag(k, board, "0 pts", POINTS_TAG_SIZE, [k.rotate(-8)]);
    const label = tag.children[0];
    tag.setPoints = (points) => {
        label.text = `${points} pts`;
        // snug around the small text
        tag.width = label.width + 4;
        tag.height = label.height + 2;
        tag.pos = k.vec2(tag.width / 2 - 3, -1);
        // how far it pokes up above the board's top edge, tilt included
        tag.overhang = Math.ceil(-tag.pos.y + tag.height / 2 + tag.width / 2 * Math.sin(Math.abs(tag.angle) * Math.PI / 180));
    };
    return tag;
}

// the words one at a time between left and right
// with small arrows at either side to step to the next / previous
// up to WORD_TILE_SCALE
// clicking the word shows its points and definition (powerupId: the powerup its player picked)
function addWordStepper(k, card, words, powerupId, left, right, top, bottom) {
    const { height: h } = k.getSprite("hexagon").data;
    const scale = Math.min(WORD_TILE_SCALE, (bottom - top) / (h * 1.5));
    const midY = (top + bottom) / 2;
    // the word sits between the arrows
    const wordLeft = left + ARROW_GAP * 2;
    const wordRight = right - ARROW_GAP * 2;
    const rowH = h * scale * 1.5; // a zigzagging word's height
    let index = 0;
    let shown = null;

    // honeycomb colored
    const arrows = addArrowPair(k, card, midY, (dir) => step(dir), colorPallete.orange, colorPallete.lightYellow, "tile");
    arrows.left.pos.x = left + ARROW_GAP;
    arrows.right.pos.x = right - ARROW_GAP;
    arrows.hide(words.length < 2); // no arrows needed for a single word

    const show = (slideFrom = 0) => {
        shown?.destroy();
        const word = words[index];
        // start looking it up now, so the definition's usually in before it's tapped
        if (word?.tiles.length) defineWord(word.tiles.map((t) => t.letter).join(""), powerupId);
        shown = card.add([
            k.pos(0, 0),
            // the word's whole spot is clickable, not just its tiles
            k.area({ shape: new k.Rect(k.vec2(wordLeft, midY - rowH / 2), wordRight - wordLeft, rowH) }),
        ]);
        shown.onClick(() => {
            if (!word || isPopupOpen(k)) return;
            k.play("tile"); // it's made of tiles
            showDefinition(k, word, powerupId);
        });
        if (word) addWordTiles(k, shown, word.tiles, (wordLeft + wordRight) / 2, midY, wordRight - wordLeft, scale);
        arrows.update(index, words.length);
        if (slideFrom) k.tween(slideFrom, 0, SLIDE_TIME, (x) => shown.pos.x = x, k.easings.easeOutQuad);
    };
    const step = (dir) => {
        const next = k.clamp(index + dir, 0, words.length - 1);
        if (next === index) return;
        index = next;
        show(dir * WORD_SLIDE);
    };
    show();
}

// the powerup chosen. clicking it shows what it does
function addItem(k, card, entry, height) {
    const powerup = powerupById(entry.powerup);
    if (!powerup || !k.getSprite(powerup.name)) return null;
    const item = card.add([
        k.sprite(powerup.name),
        k.pos(ITEM_X, height + ITEM_SINK - ITEM_HOVER),
        k.anchor("bot"),
        k.scale(ITEM_SCALE),
        k.area(),
    ]);
    item.onClick(() => {
        if (isPopupOpen(k)) return;
        k.play(powerup.name); // its own sound
        showPowerup(k, powerup);
    });
    return item;
}

// a dark wooden tag hanging from the shelf above at y, swinging in the breeze
function addHangingTag(k, root, text, y) {
    const tag = addWoodBoard(k, text, 0, { size: 8 }, [
        k.anchor("top"), // hangs from its top edge and swings from there
        k.z(1), // in front of the item it may overlap
    ], 1, 0, root, "dark");
    tag.pos.y = y;
    // the label sits at the box's anchor point, so with a top anchor move it down to the middle
    // (addTextBox's label has no pos of its own)
    tag.children[0].use(k.pos(0, tag.height / 2));
    // its shadow on the back wall, between the item (z 0) and the tag (z 1)
    const shadow = root.add([
        k.rect(0, 0, { radius: 2 }),
        k.pos(0, y),
        k.anchor("top"),
        k.color(colorPallete.darkBrown),
        k.opacity(0),
        k.z(0.5),
    ]);
    const wood = k.Color.fromHex(colorPallete.brown);
    // pinned at both top corners, so it swings forward and back about its top edge instead of
    // side to side: tilted out of the screen it looks shorter (cos of the tilt), pinned at the top.
    // two waves mixed so it doesn't swing like a clock, from a random start so tags don't move together
    const start = Math.random() * 10;
    tag.onUpdate(() => {
        const t = k.time() + start;
        const tilt = Math.sin(t * 1.6) * 0.4 + Math.sin(t * 3.1) * 0.15; // radians, + is toward you
        tag.scale = k.vec2(1, Math.cos(tilt));
        // swung toward you, the bottom lifts off the wall: the shadow drops further and fades.
        // swung back, it's pressed close and the shadow tucks in under it
        const lift = Math.max(0, tilt + 0.55); // 0 against the wall, ~1.1 at the furthest out
        shadow.width = tag.width;
        shadow.height = tag.height;
        shadow.pos = k.vec2(tag.pos.x + 1 + lift * 2, y + 1 + lift * 4);
        shadow.opacity = 0.45 - lift * 0.2;
        // tilted back it faces away from the light, so it darkens a little
        tag.color = wood.darken(Math.max(0, -tilt) * 80);
    });
    return tag;
}

// a left and a right arrow at y (set their x after), calling onStep(-1) or onStep(1), red unless
// given colors, and knocking unless given a sound. update(index, count) dims an arrow with nothing
// more that way; hide(true) hides both
function addArrowPair(k, parent, y, onStep, fill = colorPallete.red, outline = colorPallete.white, sound = "knock") {
    const left = addArrow(k, parent, -1, y, () => onStep(-1), fill, outline, sound);
    const right = addArrow(k, parent, 1, y, () => onStep(1), fill, outline, sound);
    return {
        left,
        right,
        update(index, count) {
            left.opacity = index > 0 ? 1 : DIM;
            right.opacity = index < count - 1 ? 1 : DIM;
        },
        hide(hidden) {
            left.hidden = right.hidden = hidden;
        },
    };
}

// small triangle pointing left (dir -1) or right (1), centered on y. tapping it calls onPress
function addArrow(k, parent, dir, y, onPress, fill, outline, sound) {
    const arrow = parent.add([
        k.polygon([k.vec2(-3 * dir, -4), k.vec2(3 * dir, 0), k.vec2(-3 * dir, 4)]),
        k.pos(0, y),
        k.color(fill),
        k.outline(1, k.Color.fromHex(outline)),
        k.opacity(1),
        // bigger than the triangle so it's easy to tap
        k.area({ shape: new k.Rect(k.vec2(-6, -7), 12, 14) }),
        k.z(1),
    ]);
    arrow.onClick(() => {
        // greyed out (nothing more that way): it does nothing, so no sound either
        if (isPopupOpen(k) || arrow.hidden || arrow.opacity === DIM) return;
        k.play(sound);
        onPress();
    });
    return arrow;
}
