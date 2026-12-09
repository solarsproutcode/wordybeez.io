import { colorPallete } from "../config";
import { addWoodBoard, addScroll, addHoneyButton, slideOutLeft, squash, getJson, postJson } from "../helpers";
import { addShelves } from "../objects/shelf";
import { pickLetter, ALPHABET } from "../objects/letterPicker";
import { BANNED_CHOICES, REQUIRED_CHOICES } from "../objects/letters";
import { powerupById } from "../objects/powerups";
import { addBackground, addAboutSign } from "./background";
import { isPopupOpen } from "../objects/popup";

// the leaderboard: a cupboard slides up with today's scores on its shelves (see shelf.js).
// arriving from a finished game, the score is sent first (and the player named, the first time)

const NAME_MAX = 10; // same limit as the server
const CUPBOARD_TIME = 0.6; // slide up from below the screen
// the png row the screen's bottom edge lands on: the 4th plank's bottom outline (row 242) is the
// last row shown, so the plank peeks in at the bottom but the 4th compartment doesn't
const CUPBOARD_CUT = 243;
// easeOutBack's overshoot constant. kaplay's (1.70) overshoots ~10%, ~24px here, more than the
// 19px of png below the cut. 1.2 overshoots ~5%, ~13px, so the png's end stays off screen
const CUPBOARD_BOUNCE = 1.2;

export function leaderboard(k) {
    // result is only passed when arriving from a finished game
    return k.scene("leaderboard", ({ result } = {}) => {
        // keep the title's background. opened straight from main (already played) it isn't there yet
        if (k.get("background").length === 0) addBackground(k);
        showLeaderboard(k, result);
    });
}

async function showLeaderboard(k, result) {
    if (result) {
        // the name is asked once, then remembered with the player's cookie
        const { name } = await getJson("/api/me");
        if (!name) await askName(k);
        await claimTomorrowsLetter(k, result);
        await postJson("/api/result", result);
    }
    const { points, word, me } = await getJson("/api/leaderboard");

    // sprites are needed for the cupboard, icons and word tiles
    k.onLoad(() => {
        // the cupboard, with everything on its shelves, slides up from below, overshoots, and
        // settles with its bottom off screen. it's all placed where it lands, under one parent
        // that starts a screen lower, so the shelves' tap checks work in screen coords after
        const landY = k.height() - CUPBOARD_CUT;
        const root = k.add([k.pos(0, CUPBOARD_CUT)]);
        root.add([k.sprite("cupboard"), k.pos(0, landY)]);
        addShelves(k, root, points, word, me, landY);
        // easeOutBack with a gentler overshoot (see CUPBOARD_BOUNCE)
        const c1 = CUPBOARD_BOUNCE;
        const easeOutBack = (x) => 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2;
        k.tween(root.pos.y, 0, CUPBOARD_TIME, (y) => root.pos.y = y, easeOutBack);
        // with the cupboard sliding up. not when the page opens straight onto it: until the first
        // tap the browser holds sounds back, and this one would play late, on that tap
        if (k.audioCtx.state === "running") k.play("leaderboard");
        addAboutSign(k);
        if (me) addShareButton(k, me, { points, word });
    });
}


// ---- sharing ----

const SHARE_URL = "https://wordybeez.io";

// the powerup's kind, in the shared result
const POWERUP_EMOJI = { stick: "🎇", flower: "🏵️", jar: "🍯" };

// top right, under the About sign: copies today's result to paste anywhere. boards: { points, word }, for your places
function addShareButton(k, me, boards) {
    const button = addHoneyButton(k, "Share", 60, { x: k.width() - 24, extraComps: [k.timer()] });
    const label = button.children[0];
    button.onClick(async () => {
        if (isPopupOpen(k)) return;
        k.play("round");
        squash(k, button);
        label.text = (await copyText(shareText(me, boards))) ? "Copied!" : "Oops";
        button.wait(1.5, () => label.text = "Share");
    });
}

// WordyBeez Dec 8 🐝 Buzz                 your bee's name after the bee
// 42 pts · 🎇 Stik tu et
// Most Points ⭐1/12 · Best Word 3/12      your places, a star for first
// 🟨🟨🟥🟨                                  one row per word: a tile each, red for a trapped one
// https://wordybeez.io
function shareText({ name, points, powerup, words }, boards) {
    // today in UTC, the day everyone's game is
    const day = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    const picked = powerupById(powerup);
    const pointsLine = picked ? `${points} pts · ${POWERUP_EMOJI[picked.name]} ${picked.title}` : `${points} pts`;
    const place = ({ place, total }) => `${place === 1 ? "⭐" : ""}${place ?? "-"}/${total}`;
    const places = `Most Points ${place(boards.points)} · Best Word ${place(boards.word)}`;
    const rows = words.map((word) => word.tiles.map((tile) => tile.trapped ? "🟥" : "🟨").join(""));
    return [`WordyBeez ${day} 🐝 ${name}`, pointsLine, places, ...rows, SHARE_URL].join("\n");
}

// true once copied. the clipboard api needs a secure page (https or localhost); otherwise an
// offscreen textarea is copied the old way
async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.append(area);
        area.select();
        const copied = document.execCommand("copy");
        area.remove();
        return copied;
    }
}


// ---- tomorrow's letter ----

// Honey Pot Police bans a letter they didn't play for tomorrow, Honeymoon requires one they did.
// only letters that keep tomorrow playable are offered (no banned vowels, no required Z, see
// letters.js). only the first claim each day counts
async function claimTomorrowsLetter(k, { powerup, words }) {
    const rule = { police: "banned", honeymoon: "required" }[powerup];
    if (!rule) return;
    const played = new Set(words.flatMap((word) => word.tiles.map((tile) => tile.letter)));
    const choices = rule === "banned" ? BANNED_CHOICES : REQUIRED_CHOICES;
    const letters = ALPHABET.filter((letter) => choices.includes(letter) && played.has(letter) === (rule === "required"));
    if (letters.length === 0) return; // nothing to offer, e.g. Honeymoon with no words delivered
    const prompt = rule === "banned" ? "Ban a letter tomorrow" : "Require a letter tomorrow";
    const letter = await pickLetter(k, prompt, letters);
    const { claimed } = await postJson("/api/claims", { rule, letter });
    if (!claimed) {
        const note = addWoodBoard(k, "Another bee got there first", 160, { width: 140 });
        await new Promise((resolve) => k.wait(1.5, resolve));
        note.destroy();
    }
}


// ---- naming your bee ----

// first game over only: type a name, saved to the server for every day after. once it's in,
// everything slides out to the left, like leaving the title or the game
function askName(k) {
    return new Promise((resolve) => {
        const prompt = addScroll(k, "Present your bee", 130, { size: 16, font: "bitmgothic" }); // a royal summons
        // honey colored, like the powerup card's Use button
        const submit = addHoneyButton(k, "Submit", 190, { size: 16 });
        const input = addNameInput();
        input.focus();

        let sent = false;
        const done = async () => {
            const name = input.value.trim();
            if (!name || sent) return;
            sent = true;
            k.play("knock");
            squash(k, submit);
            await postJson("/api/name", { name });
            slideInputOutLeft(input);
            await new Promise((slid) => slideOutLeft(k, slid));
            input.remove();
            prompt.destroy();
            submit.destroy();
            resolve();
        };
        input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") done();
        });
        submit.onClick(done);
    });
}

// the name input isn't a game object, so slideOutLeft can't move it: it slides the same way with
// css, a screen's width left, with the same length and easing (kaplay's easeInBack)
function slideInputOutLeft(input) {
    const screenWidth = input.parentElement.clientWidth;
    input.style.transition = "transform 0.5s cubic-bezier(0.36, 0, 0.66, -0.56)";
    input.style.transform = `translate(calc(-50% - ${screenWidth}px), -50%)`;
}

// a real html input over the game, so phones bring up their keyboard
function addNameInput() {
    const root = document.getElementById("game");
    root.style.position = "relative";
    root.style.overflow = "hidden"; // so sliding out, it disappears at the game's edge, not over the border
    const input = document.createElement("input");
    input.maxLength = NAME_MAX;
    Object.assign(input.style, {
        position: "absolute",
        left: "50%",
        top: "50%", // game y 160, between the prompt and submit
        transform: "translate(-50%, -50%)",
        width: "60%",
        zIndex: "10", // above the crt filter canvas
        // 16 game pixels, scaled like the game (see #game's height in index.html)
        fontSize: "calc(min(100vh, 100vw * 320 / 180) * 16 / 320)",
        fontFamily: "yoster", // loaded by kaplay's loadFont
        textAlign: "center",
        color: colorPallete.darkBrown,
        background: colorPallete.lightYellow,
        border: `2px solid ${colorPallete.hazel}`,
        borderRadius: "4px",
        outline: "none",
    });
    root.append(input);
    return input;
}

