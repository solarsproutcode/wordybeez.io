import { colorPallete } from "../config";
import { addTextBox } from "../helpers";
import { addShelves } from "../objects/shelf";
import { addBackground } from "./background";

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
    });
}


// ---- naming your bee ----

// first game over only: type a name, saved to the server for every day after
function askName(k) {
    return new Promise((resolve) => {
        const prompt = addTextBox(k, "Name your bee", 130, colorPallete.lightYellow, colorPallete.darkBrown, { size: 16 });
        const submit = addTextBox(k, "Submit", 190, colorPallete.red, colorPallete.white, { size: 16 }, [
            k.area(),
            k.outline(2, k.Color.fromHex(colorPallete.white)),
        ]);
        const input = addNameInput();
        input.focus();

        let sent = false;
        const done = async () => {
            const name = input.value.trim();
            if (!name || sent) return;
            sent = true;
            submit.tween(k.vec2(1.2, 0.8), k.vec2(1), 0.3, (s) => submit.scale = s, k.easings.easeOutElastic);
            await postJson("/api/name", { name });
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

// a real html input over the game, so phones bring up their keyboard
function addNameInput() {
    const root = document.getElementById("game");
    root.style.position = "relative";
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


// ---- talking to the server ----

async function getJson(url) {
    return (await fetch(url)).json();
}

async function postJson(url, body) {
    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    return res.json();
}
