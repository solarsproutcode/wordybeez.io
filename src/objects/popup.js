import { colorPallete } from "../config";
import { addRedTag, addTextBox, addHoneyButton } from "../helpers";
import { addWordTiles, addLetter } from "./tile";
import { defineWord } from "./dictionary";
import { addCross, addCheck } from "./rule";
import { LETTER_POINTS } from "./letters";

// popups: on the leaderboard, a word's points and definition or the powerup someone picked; in
// the game, today's rule (rule.js fills it in); the credits, from the About sign; and how to play,
// from the Help sign (and on the first visit).
// each shades the screen with a box in the middle. tap anywhere to close

const POPUP_W = 150;
const DEF_SIZE = 8; // definition and powerup description text
const POWERUP_POPUP_H = 110; // powerup popup's height, so the powerup behind the text is big
const POPUP_FADE = 0.25; // the powerup behind the popup's text, faded so the text reads
const BUTTON_H = 22; // room for a button along the popup's bottom

// while a popup is up, the shelves ignore presses and scrolling
export function isPopupOpen(k) {
    return k.get("popup").length > 0;
}

const LOOKING_UP = "Looking it up...";

// the tapped word, big, with its points and definition. it opens right away, and the definition
// fills in once it's in (see dictionary.js). usually it already is: the leaderboard looks each
// word up as it's shown. powerupId: the powerup its player picked
export function showDefinition(k, word, powerupId) {
    if (word.tiles.length === 0) return;
    const lookup = defineWord(word.tiles.map((t) => t.letter).join(""), powerupId);
    const popupH = definitionPopupHeight(k, LOOKING_UP);
    let text = null;
    openPopup(k, popupH, (popup, top) => {
        // full size tiles zigzag over ~38px, so center them far enough down to clear the top edge
        addWordTiles(k, popup, word.tiles, 0, top + 26, POPUP_W - 16, 1);
        // a small red tag pinned over the top left corner, straddling the edge at a slight tilt
        const points = addRedTag(k, popup, `${word.points} pts`, 8, [k.rotate(-8)]);
        points.pos = k.vec2(-POPUP_W / 2 + 4 + points.width / 2, top);
        text = addPopupText(k, popup, LOOKING_UP, top + 50);
    });
    const popup = k.get("popup")[0];
    lookup.then((definition) => {
        if (!popup.exists()) return; // closed before it came in
        const newText = definitionText(definition);
        const newH = definitionPopupHeight(k, newText);
        // the popup is centered, so its top moves by half the change: everything in it moves too
        for (const child of popup.children) child.pos.y += (popupH - newH) / 2;
        popup.height = newH;
        text.text = newText;
    });
}

// room for the tiles, then the text under them
function definitionPopupHeight(k, text) {
    return 50 + textHeight(k, text) + 8;
}

// the powerup they picked: big and faded behind, with its name and ability on top of it.
// button (optional): { label, onPress }, along the bottom. onPress null greys it out
export function showPowerup(k, { name, title, description }, button = null) {
    const text = description || "";
    const heading = { text: title || name, size: 12, font: "bitmgothic", align: "center", width: POPUP_W - 12 };
    const headingH = k.formatText(heading).height;
    const pad = 6;
    const gap = 4;
    const textH = headingH + gap + textHeight(k, text);
    const buttonH = button ? BUTTON_H : 0;
    // tall enough for the powerup to be big, or for the text (and button) if that's taller
    const popupH = Math.max(POWERUP_POPUP_H, textH + buttonH + pad * 2);
    const close = openPopup(k, popupH, (popup, top) => {
        const sprite = k.getSprite(name)?.data;
        if (sprite) {
            // as big as fits inside the box's outline
            const scale = Math.min((POPUP_W - pad * 2) / sprite.width, (popupH - pad * 2) / sprite.height);
            popup.add([
                k.sprite(name),
                k.pos(0, 0),
                k.anchor("center"),
                k.scale(scale),
                k.opacity(POPUP_FADE),
            ]);
        }
        // the name (wraps for long ones like "Nectar of the Gods") and ability, centered on it
        // (above the button, if there is one)
        const textTop = top + (popupH - buttonH - textH) / 2;
        popup.add([
            k.text(heading.text, heading),
            k.pos(0, textTop),
            k.anchor("top"),
            k.color(colorPallete.brown),
        ]);
        addPopupText(k, popup, text, textTop + headingH + gap);
        if (button) addPopupButton(k, popup, top + popupH - pad - BUTTON_H / 2, button, () => close());
    });
}

// the credits: each heading, and what it covers
const CREDITS = [
    ["Made by", "Solar Sprout\nsolarsprout.online"],
    ["Fonts", "04b30 by Yuji Oshimoto\nBitmgothic by Nomi\nYoster Island by codeman38"],
    ["Words", "scrabble-dictionary (NWL)\nFree Dictionary API\nWiktionary (CC BY-SA 4.0)\nUrban Dictionary"],
    ["Made with", "KAPLAY, glowbox CRT, double-metaphone, fastest-levenshtein, urban-dictionary-client"],
];

// "About" and the credits, each heading in brown
export function showAbout(k) {
    const heading = { size: 12, font: "bitmgothic" };
    const line = { size: DEF_SIZE, font: "yoster", width: POPUP_W - 12 };
    const height = (text, options) => k.formatText({ text, ...options }).height;
    const pad = 6;
    const gap = 6; // under "About", and between credits
    // each text in order, with where it starts down the popup
    const texts = [{ text: "About", options: heading, color: colorPallete.brown, center: true }];
    for (const [title, credit] of CREDITS) {
        texts.push({ text: title, options: line, color: colorPallete.brown });
        texts.push({ text: credit, options: line, color: colorPallete.darkBrown, after: gap });
    }
    let y = pad;
    for (const t of texts) {
        t.y = y;
        y += height(t.text, t.options) + (t.after ?? (t.center ? gap : 0));
    }
    const popupH = y - gap + pad;
    openPopup(k, popupH, (popup, top) => {
        for (const t of texts) {
            popup.add([
                k.text(t.text, t.options),
                k.pos(t.center ? 0 : -(POPUP_W - 12) / 2, top + t.y),
                k.anchor(t.center ? "top" : "topleft"),
                k.color(t.color),
            ]);
        }
    });
}

// how to play, a page at a time: each page's heading, its picture (drawn centered on 0, y, within
// PICTURE_H) and a line of text under it
const PICTURE_H = 52;
const tiles = (word) => [...word].map((letter) => ({ letter }));
const HOW_TO_PLAY = [
    {
        title: "Welcome to WordyBeez",
        text: "Same letters for everyone. One game a day",
        picture: (k, popup, y) => addWordTiles(k, popup, tiles("BEE"), 0, y, POPUP_W - 16, 1),
    },
    {
        title: "Pick a powerup",
        text: "Tap one to see what it does, pick one, then Beegin",
        // the stick, flower and jar side by side, all scaled alike (so they keep their sizes on
        // the title) to fit the tallest, the jar
        picture: (k, popup, y) => ["stick", "flower", "jar"].forEach((name, i) => {
            const scale = PICTURE_H / k.getSprite("jar").data.height;
            popup.add([k.sprite(name), k.pos((i - 1) * 45, y), k.anchor("center"), k.scale(scale)]);
        }),
    },
    {
        title: "Spell words",
        text: "Tap cells to spell a word, then deliver it",
        picture: (k, popup, y) => {
            addWordTiles(k, popup, tiles("HONEY"), 0, y - 10, POPUP_W - 16, 0.7);
            addHoneyButton(k, "Deliver to Queen", y + 18, { size: 8, pop: false, x: 0, parent: popup });
        },
    },
    {
        title: "Word points",
        text: "Each letter's points are in its corner. A word scores them all added up",
        // BUZZ with each tile's points in its corner (red, like the board's), and its total in red
        // (like a delivered word's)
        picture: (k, popup, y) => {
            const word = "BUZZ";
            for (const [i, hex] of addWordTiles(k, popup, tiles(word), 0, y - 8, POPUP_W - 16, 0.85).entries()) {
                hex.add([
                    k.text(String(LETTER_POINTS[word[i]]), { size: 8, font: "yoster" }),
                    k.pos(9, 8),
                    k.anchor("right"),
                    k.color(colorPallete.red),
                ]);
            }
            popup.add([
                k.text(`+${[...word].reduce((sum, letter) => sum + LETTER_POINTS[letter], 0)}`, { size: 12, font: "yoster" }),
                k.pos(0, y + 20),
                k.anchor("center"),
                k.color(colorPallete.red),
            ]);
        },
    },
    {
        title: "Five rounds",
        text: "One word a round, 30 seconds each. Then discard a cell, and more fly in",
        picture: (k, popup, y) => {
            addWordTiles(k, popup, tiles("12345"), 0, y - 10, POPUP_W - 16, 0.7);
            // the round timer's green bush (see game.js), smaller, counting down: red with a
            // tick for the last few seconds, then it starts over
            const timer = addTextBox(k, "30", y + 16, colorPallete.green, colorPallete.white, { size: 12, font: "bitmgothic" }, [], 1, 0, popup);
            timer.width += 8;
            timer.height += 2;
            timer.radius = timer.height / 2;
            const label = timer.children[0];
            let secondsLeft = 30;
            timer.loop(1, () => {
                secondsLeft = secondsLeft === 0 ? 30 : secondsLeft - 1;
                label.text = String(secondsLeft);
                timer.color = k.Color.fromHex(secondsLeft <= 5 ? colorPallete.red : colorPallete.green);
                if (secondsLeft <= 5) {
                    timer.tween(k.vec2(1.2), k.vec2(1), 0.3, (s) => timer.scale = s, k.easings.easeOutElastic);
                }
            });
        },
    },
    {
        title: "Trapped cells",
        text: "Surround a cell on all six sides to trap it. It turns red and is worth 10 more points",
        // a red tile with six around it, worth 10 more
        picture: (k, popup, y) => {
            const scale = 0.55;
            const { width: w, height: h } = k.getSprite("hexagon").data;
            const around = [[0, -1], [0, 1], [-0.75, -0.5], [0.75, -0.5], [-0.75, 0.5], [0.75, 0.5]];
            for (const [dx, dy] of [[0, 0], ...around]) {
                popup.add([
                    k.sprite(dx === 0 && dy === 0 ? "hexagon2" : "hexagon"),
                    k.pos(dx * w * scale, y + dy * h * scale),
                    k.anchor("center"),
                    k.scale(scale),
                ]);
            }
            popup.add([
                k.text("+10", { size: 8, font: "yoster" }),
                k.pos(0, y),
                k.anchor("center"),
                k.color(colorPallete.darkBrown), // like a trapped tile's points
            ]);
        },
    },
    {
        title: "By royal decree",
        text: "Each day a letter is banned or required. Tap its badge in the corner to check",
        // a tile with the X, and one with the check
        picture: (k, popup, y) => [addCross, addCheck].forEach((addMark, i) => {
            const tile = popup.add([k.sprite("hexagon"), k.pos((i * 2 - 1) * 25, y), k.anchor("center")]);
            addLetter(k, tile, i === 0 ? "Q" : "E");
            addMark(k, tile);
        }),
    },
    {
        title: "The leaderboard",
        text: "Most points or best word. Come back tomorrow!",
        picture: (k, popup, y) => {
            const scale = PICTURE_H / k.getSprite("cupboard").data.height;
            popup.add([k.sprite("cupboard"), k.pos(0, y), k.anchor("center"), k.scale(scale)]);
        },
    },
];

// how to play, as a page of HOW_TO_PLAY with a Next button (Got it on the last), from page 0.
// only the first page pops in, the next ones swap in place. firstTime: it can't be closed until
// Got it, so the first visit reads it all
export function showHowToPlay(k, page = 0, firstTime = false) {
    const { title, text, picture } = HOW_TO_PLAY[page];
    const last = page === HOW_TO_PLAY.length - 1;
    const heading = { text: title, size: 12, font: "bitmgothic", align: "center", width: POPUP_W - 12 };
    const headingH = k.formatText(heading).height;
    const pad = 6;
    const gap = 4;
    const popupH = pad + headingH + gap + PICTURE_H + gap + textHeight(k, text) + gap + BUTTON_H + pad;
    const close = openPopup(k, popupH, (popup, top) => {
        popup.add([
            k.text(title, heading),
            k.pos(0, top + pad),
            k.anchor("top"),
            k.color(colorPallete.brown),
        ]);
        const pictureTop = top + pad + headingH + gap;
        picture(k, popup, pictureTop + PICTURE_H / 2);
        addPopupText(k, popup, text, pictureTop + PICTURE_H + gap);
        const buttonY = top + popupH - pad - BUTTON_H / 2;
        // which page, in the lower left
        popup.add([
            k.text(`${page + 1}/${HOW_TO_PLAY.length}`, { size: DEF_SIZE, font: "yoster" }),
            k.pos(-POPUP_W / 2 + 8, buttonY),
            k.anchor("left"),
            k.color(colorPallete.brown),
        ]);
        addPopupButton(k, popup, buttonY, {
            label: last ? "Got it" : "Next",
            onPress: () => { if (!last) showHowToPlay(k, page + 1, firstTime); },
        }, () => close());
    }, { closeInside: false, closeOutside: !firstTime, pop: page === 0 });
}

// a honey colored button in the popup's lower right that closes it, then calls onPress. greyed out
// (and does nothing) if onPress is null
function addPopupButton(k, popup, y, { label, onPress }, close) {
    const button = onPress
        ? addHoneyButton(k, label, y, { pop: false, x: 0, parent: popup, extraComps: ["popupButton"] })
        : addTextBox(k, label, y, colorPallete.hazel, colorPallete.white, { font: "bitmgothic" }, [], 1, 0, popup);
    // its right edge 6px in from the popup's (addTextBox has sized it by now)
    button.pos.x = POPUP_W / 2 - 6 - button.width / 2;
    if (!onPress) return;
    button.onClick(() => {
        k.play("knock");
        close();
        onPress();
    });
}

// shades the screen and pops a box in the middle. fill(popup, top) adds its contents, placed
// around the popup's center (top is its top edge). returns a function that closes it.
// closeInside false: a tap on the box itself doesn't close it (how to play, so a stray tap doesn't
// lose the page). closeOutside false: nor does one outside it, only its button (how to play the
// first time, read to the end). pop false: it's there at once, no pop in (how to play's next page)
export function openPopup(k, popupH, fill, { closeInside = true, closeOutside = true, pop = true } = {}) {
    const shade = k.add([
        k.rect(k.width(), k.height()),
        k.color(colorPallete.darkBrown),
        k.opacity(0.4),
        k.area(),
        k.z(10),
    ]);
    const popup = k.add([
        k.rect(POPUP_W, popupH, { radius: 4 }),
        k.pos(k.width() / 2, k.height() / 2),
        k.anchor("center"),
        k.color(colorPallete.lightYellow),
        k.outline(2, k.Color.fromHex(colorPallete.brown)),
        k.scale(pop ? 0 : 1),
        k.timer(),
        k.z(11),
        "popup",
    ]);
    fill(popup, -popupH / 2);
    // pops in like the other boxes
    if (pop) popup.tween(0, 1, 0.25, (s) => popup.scale = k.vec2(s), k.easings.easeOutBack);

    // the press that opened the popup also lands on the new shade, so only close on a press
    // after that one is released
    let ready = false;
    const release = k.onMouseRelease(() => ready = true);
    const close = () => {
        release.cancel();
        shade.destroy();
        popup.destroy();
    };
    shade.onClick(() => {
        // a press on one of the popup's buttons is the button's, not the shade's
        if (!ready || popup.get("popupButton").some((button) => button.isHovering())) return;
        const mouse = k.mousePos();
        const inside = Math.abs(mouse.x - popup.pos.x) <= POPUP_W / 2 && Math.abs(mouse.y - popup.pos.y) <= popupH / 2;
        if (inside ? !closeInside : !closeOutside) return;
        close();
    });
    return close;
}

// wrapped popup text, size and width shared by both popups
function addPopupText(k, popup, text, y) {
    return popup.add([
        k.text(text, { size: DEF_SIZE, font: "yoster", width: POPUP_W - 12 }),
        k.pos(-(POPUP_W - 12) / 2, y),
        k.color(colorPallete.darkBrown),
    ]);
}

function textHeight(k, text) {
    return k.formatText({ text, size: DEF_SIZE, font: "yoster", width: POPUP_W - 12 }).height;
}

// "noun: a sweet fluid made by bees...". a Stik tu et or Comb Over word shows the real word it
// counted as first, then that word's definition
function definitionText(def) {
    const meaning = !def?.text ? "No definition found"
        : def.partOfSpeech ? `${def.partOfSpeech}: ${def.text}` : def.text;
    return def?.countsAs ? `Counts as "${def.countsAs.toUpperCase()}"\n${meaning}` : meaning;
}
