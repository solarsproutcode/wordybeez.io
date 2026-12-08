import { colorPallete } from "../config";
import { addRedTag } from "../helpers";
import { addWordTiles } from "./tile";

// the leaderboard's popups: a word's points and definition, or the powerup someone picked.
// each shades the screen with a box in the middle. tap anywhere to close

const POPUP_W = 150;
const DEF_SIZE = 8; // definition and powerup description text
const POWERUP_POPUP_H = 110; // powerup popup's height, so the powerup behind the text is big
const POPUP_FADE = 0.25; // the powerup behind the popup's text, faded so the text reads

// while a popup is up, the shelves ignore presses and scrolling
export function isPopupOpen(k) {
    return k.get("popup").length > 0;
}

// the tapped word, big, with its points and definition
export function showDefinition(k, word) {
    if (word.tiles.length === 0) return;
    const text = definitionText(word);
    const popupH = 50 + textHeight(k, text) + 8;
    openPopup(k, popupH, (popup, top) => {
        // full size tiles zigzag over ~38px, so center them far enough down to clear the top edge
        addWordTiles(k, popup, word.tiles, 0, top + 26, POPUP_W - 16, 1);
        // a small red tag pinned over the top left corner, straddling the edge at a slight tilt
        const points = addRedTag(k, popup, `${word.points} pts`, 8, [k.rotate(-8)]);
        points.pos = k.vec2(-POPUP_W / 2 + 4 + points.width / 2, top);
        addPopupText(k, popup, text, top + 50);
    });
}

// the powerup they picked: big and faded behind, with its name and ability on top of it
export function showPowerup(k, { name, title, description }) {
    const text = description || "";
    const heading = { text: title || name, size: 12, font: "yoster", align: "center", width: POPUP_W - 12 };
    const headingH = k.formatText(heading).height;
    const pad = 6;
    const gap = 4;
    const textH = headingH + gap + textHeight(k, text);
    // tall enough for the powerup to be big, or for the text if that's taller
    const popupH = Math.max(POWERUP_POPUP_H, textH + pad * 2);
    openPopup(k, popupH, (popup, top) => {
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
        const textTop = top + (popupH - textH) / 2;
        popup.add([
            k.text(heading.text, heading),
            k.pos(0, textTop),
            k.anchor("top"),
            k.color(colorPallete.darkBrown),
        ]);
        addPopupText(k, popup, text, textTop + headingH + gap);
    });
}

// shades the screen and pops a box in the middle. fill(popup, top) adds its contents, placed
// around the popup's center (top is its top edge)
function openPopup(k, popupH, fill) {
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
        k.scale(0),
        k.timer(),
        k.z(11),
        "popup",
    ]);
    fill(popup, -popupH / 2);
    // pops in like the other boxes
    popup.tween(0, 1, 0.25, (s) => popup.scale = k.vec2(s), k.easings.easeOutBack);

    // the press that opened the popup also lands on the new shade, so only close on a press
    // after that one is released
    let ready = false;
    const release = k.onMouseRelease(() => ready = true);
    shade.onClick(() => {
        if (!ready) return;
        release.cancel();
        shade.destroy();
        popup.destroy();
    });
}

// wrapped popup text, size and width shared by both popups
function addPopupText(k, popup, text, y) {
    popup.add([
        k.text(text, { size: DEF_SIZE, font: "yoster", width: POPUP_W - 12 }),
        k.pos(-(POPUP_W - 12) / 2, y),
        k.color(colorPallete.darkBrown),
    ]);
}

function textHeight(k, text) {
    return k.formatText({ text, size: DEF_SIZE, font: "yoster", width: POPUP_W - 12 }).height;
}

// "noun: a sweet fluid made by bees..."
function definitionText(word) {
    const def = word.definition;
    return def ? `${def.partOfSpeech}: ${def.text}` : "No definition found";
}
