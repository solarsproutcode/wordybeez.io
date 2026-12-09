import { colorPallete } from "../config";
import { addScroll, addWoodBoard, getJson } from "../helpers";
import { DEV } from "../dev";
import { loadLetters, todayRule, todayPowerups } from "./letters";
import { POWERUPS, RULE_JAR, CLAIM_JARS } from "./powerupList";
import { isPopupOpen } from "./popup";

// every powerup's name, which is also its sprite's name
export const POWERUP_NAMES = Object.keys(POWERUPS);

// a powerup choice by its id ("doubleDip"): { id, name (its sprite), title, description }, or
// null for an unknown id. results save just the id, and the leaderboard looks the rest up here
export function powerupById(id) {
    for (const [name, { choices }] of Object.entries(POWERUPS)) {
        const choice = Object.values(choices).find((c) => c.id === id);
        if (choice) return { id, name, title: choice.title, description: choice.description };
    }
    return null;
}

// the powerup picked on the title screen: as powerupById gives it, or null
export let chosenPowerup = null;

// is this the powerup picked, by its id (e.g. "doubleDip")
export function hasPowerup(id) {
    return chosenPowerup?.id === id;
}

// the three powerups, bobbing. clicking one picks it: it stops bobbing, gets a highlight, and its
// title and description show below. onSelect() is called on each pick. while locked() is true
// (Start was pressed), clicks are ignored so the pick can't change
export function addPowerups(k, { onSelect = () => {}, locked = () => false } = {}) {
    // today's choice of each powerup (its number, 1-4), from the server with today's letters, so
    // every player gets the same ones. null until they're in (a click tries again)
    let dailyPowerups = null;
    const loadOptions = () => Promise.all([loadLetters(), getJson("/api/claims")])
        .then(([loaded, { free }]) => {
            if (loaded && todayPowerups) dailyPowerups ??= todaysChoices(free);
        })
        .catch((err) => console.error("couldn't load today's powerups", err));
    loadOptions();
    chosenPowerup = null; // nothing picked yet (dev mode comes back here after a game)
    let selectedItem = null;
    // pinned up at a slight tilt
    addScroll(k, "Her majesty requests you choose", 220, { width: 100, font: "bitmgothic" }, [k.rotate(-2), "selected"]);
    for (const [i, [name, val]] of Object.entries(POWERUPS).entries()) {
        if (!k.getSprite(name)) {
            continue
        }
        const item = k.add([
            k.sprite(name),
            k.pos(val.x, 110),
            k.anchor("center"),
            k.area(),
            k.rotate(0),
            k.timer(),
            k.z(1), // keep powerups on top of the highlight
            name,
            "powerup"
        ]);
        addIdleAnim(k, item, i);
        k.onClick(name, async () => {
            if (locked() || isPopupOpen(k)) return;
            if (!dailyPowerups) await loadOptions();
            if (!dailyPowerups || locked()) return;
            if (selectedItem === item && !DEV) return; // already selected
            k.play(name); // its own sound
            if (selectedItem === item) {
                // dev mode: tapping it again steps through its 4 choices, to test each one
                dailyPowerups[name] = dailyPowerups[name] % 4 + 1;
            }
            const text = val.choices[dailyPowerups[name]]
            k.destroyAll("selected");
            // the previously selected powerup goes back to bobbing, this one stops
            if (selectedItem) setBobbing(k, selectedItem, true);
            setBobbing(k, item, false);
            selectedItem = item;
            chosenPowerup = powerupById(text.id);
            addHighlight(k, item);
            const title = addServingBoard(k, text.title);
            // wrap description text
            const description = addScroll(k, text.description, 0, { width: 100 }, ["selected"])
            // description is always 8 pixels below title
            description.pos.y = title.pos.y + (title.height / 2) + (description.height / 2) + 8
            onSelect();
        })
    }
}

// today's choice number of each powerup: { stick, flower, jar }. the jar's claim on tomorrow
// (Honey Pot Police, Honeymoon) is only offered while tomorrow's rule is still free
function todaysChoices(claimsFree) {
    const { stick, flower, jar } = todayPowerups;
    const ids = { stick, flower, jar: CLAIM_JARS.includes(jar) && !claimsFree ? RULE_JAR[todayRule.rule] : jar };
    const number = (name) => Number(Object.keys(POWERUPS[name].choices).find((n) => POWERUPS[name].choices[n].id === ids[name]));
    return { stick: number("stick"), flower: number("flower"), jar: number("jar") };
}

// i = the item's index
function addIdleAnim(k, item, i) {
    item.baseY = item.pos.y;
    item.bobAmount = 1;

    // float 1.5 pixels up and down
    // item is offset by i for randomness
    item.onUpdate(() => {
        item.pos.y = item.baseY + Math.sin(k.time() * 2.5 + i * 2) * 1.5 * item.bobAmount;
    });
}

// changes to either 0 or 1, easing in between
function setBobbing(k, item, on) {
    item.bobTween?.cancel();
    item.bobTween = item.tween(item.bobAmount, on ? 1 : 0, 0.15,
        (v) => item.bobAmount = v, k.easings.easeOutQuad); // easeOutQuad quick first then slow
}

function addHighlight(k, item) {
    const padding = 4;
    const highlight = k.add([
        k.rect(item.width + padding * 2, item.height + padding * 2, { radius: 4 }),
        k.pos(item.pos.x, item.baseY),
        k.anchor("center"),
        k.color(colorPallete.lightYellow),
        k.outline(2, k.Color.fromHex(colorPallete.hazel)),
        k.opacity(0.75),
        k.scale(0),
        k.z(0), // draw layer behind powerups
        k.timer(),
        "selected"
    ]);
    // Pop in
    highlight.tween(0, 1, 0.2, (s) => highlight.scale = k.vec2(s), k.easings.easeOutBack);
    return highlight;
}

// the picked powerup's name on a wooden serving board, lying on the picnic blanket: wood a shade
// darker than the parchment description under it, with grain and rounded corners
function addServingBoard(k, name) {
    return addWoodBoard(k, name, 180, { size: 16, width: 100, font: "bitmgothic" }, ["selected"]);
}
