import { colorPallete } from "../config";
import { addLetter } from "./tile";
import { todayRule } from "./letters";
import { isPopupOpen, openPopup } from "./popup";
import { hasPowerup } from "./powerups";
import { RULE_JAR } from "./powerupList";

// today's rule, shown as the game starts: its letter's tile slides in from the right, a red X
// (banned) or green check (required) pops on over it, then it shrinks into the bottom right and
// stays there all game, just left of the powerup icon's corner. tapping it opens a popup with
// the rule, and the mark pops on again there

const SHOW_Y = 120; // where it's shown first: the word's row, empty as the game starts
export const CORNER = [136, 300]; // where it lives after: bottom right, left of the powerup icon (x 162)
const CORNER_SCALE = 0.6;

export function addRuleBadge(k) {
    const { rule, letter } = todayRule;
    if (!letter) return;
    const badge = k.add([
        k.sprite("hexagon"),
        k.pos(k.width() + 20, SHOW_Y), // just off the right edge
        k.anchor("center"),
        k.scale(1),
        k.area(),
        k.timer(),
        k.z(5), // over the tiles flying in
    ]);
    addLetter(k, badge, letter);
    const mark = addMark(k, badge, rule);

    // slides in, the mark pops on, a moment to read it, then off to the corner
    badge.tween(badge.pos, k.vec2(k.width() / 2, SHOW_Y), 0.5, (p) => badge.pos = p, k.easings.easeOutBack)
        .onEnd(() => {
            popMark(k, mark);
            badge.wait(1, () => {
                badge.tween(badge.pos, k.vec2(...CORNER), 0.4, (p) => badge.pos = p, k.easings.easeInOutQuad);
                badge.tween(1, CORNER_SCALE, 0.4, (s) => badge.scale = k.vec2(s), k.easings.easeInOutQuad);
            });
        });

    badge.onClick(() => {
        if (isPopupOpen(k)) return;
        k.play("knock");
        showRule(k, rule, letter);
    });
}

// "By royal decree" as the heading, "Banned letter" or "Required letter" under it (styled like a
// powerup's name and description), then the letter's tile with its mark popping on (once the
// popup has popped in)
function showRule(k, rule, letter) {
    openPopup(k, 66, (popup, top) => {
        popup.add([
            k.text("By royal decree", { size: 12, font: "bitmgothic" }),
            k.pos(0, top + 6),
            k.anchor("top"),
            k.color(colorPallete.brown),
        ]);
        popup.add([
            k.text(rule === "banned" ? "Banned letter" : "Required letter", { size: 8, font: "yoster" }),
            k.pos(0, top + 20),
            k.anchor("top"),
            k.color(colorPallete.darkBrown),
        ]);
        const tile = popup.add([k.sprite("hexagon"), k.pos(0, top + 46), k.anchor("center")]);
        addLetter(k, tile, letter);
        const mark = addMark(k, tile, rule);
        mark.wait(0.25, () => popMark(k, mark));
    });
}

// a board tile with the banned letter wears the X too (none once Pot of Gold lifts the rule).
// called again when its letter changes (Full Bloom), so the X comes or goes with it
export function markIfBanned(k, hex) {
    const { rule, letter } = todayRule;
    for (const mark of hex.get("bannedMark")) mark.destroy();
    if (rule === "banned" && hex.letter === letter && !hasPowerup(RULE_JAR.banned)) {
        addCross(k, hex).use("bannedMark");
    }
}

// the rule's mark over a tile, hidden until popMark: an X if banned, a check if required
function addMark(k, tile, rule) {
    const mark = rule === "banned" ? addCross(k, tile) : addCheck(k, tile);
    mark.scale = k.vec2(0);
    return mark;
}

function popMark(k, mark) {
    mark.tween(0, 1, 0.3, (s) => mark.scale = k.vec2(s), k.easings.easeOutBack);
}

// a red X over the tile: two crossed bars (how to play shows it too)
export function addCross(k, tile) {
    const mark = tile.add([k.pos(0, 0), k.scale(1), k.timer()]);
    for (const angle of [45, -45]) addBar(k, mark, colorPallete.red, 3, 24, 0, 0, angle);
    return mark;
}

// a green check over the tile: a short bar and a long one meeting at the bottom
export function addCheck(k, tile) {
    const mark = tile.add([k.pos(0, 0), k.scale(1), k.timer()]);
    addBar(k, mark, colorPallete.green, 3, 10, -5, 3, -45);
    addBar(k, mark, colorPallete.green, 3, 20, 3, -1, 35);
    return mark;
}

// one stroke of a mark: a bar, see-through so the letter shows under it
function addBar(k, mark, color, width, height, x, y, angle) {
    mark.add([
        k.rect(width, height, { radius: 1 }),
        k.pos(x, y),
        k.anchor("center"),
        k.rotate(angle),
        k.color(color),
        k.opacity(0.55),
    ]);
}
