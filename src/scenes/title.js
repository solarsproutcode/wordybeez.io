import { colorPallete } from "../config";
import { addPowerups } from "../objects/powerups"
import { addTextBox, addRedTag, slideOutLeft, squash, flyBee, getJson, postJson } from "../helpers"
import { DEV } from "../dev"
import { addBackground, addSigns } from "./background"
import { isPopupOpen, showHowToPlay } from "../objects/popup"
import { loadLetters, todayUTC } from "../objects/letters"
import { loadDictionary } from "../objects/dictionary"

// true once Beegin is pressed, button presses on powerups stop
let starting = false;

export function title(k) {
    return k.scene("title", () => {
        starting = false;
        const day = todayUTC(); // the day these powerup choices are for
        addBackground(k)
        k.add([
            k.sprite("picnic"),
            k.pos(k.width()/2, 220),
            k.anchor("center"),
        ]);
        const startGame = addStartButton(k, () => onStartFn(k, day));
        if (DEV) addRedTag(k, k, "DEV", 8, ["shrinksAway"]).pos = k.vec2(14, 8);
        addSigns(k);
        addPowerups(k, {
            onSelect: () => setStartReady(k, startGame),
            locked: () => starting,
        })
        // the first visit: how to play, once the sprites it draws are in (after that, from the
        // Help sign)
        if (!localStorage.getItem("seenHowToPlay")) {
            localStorage.setItem("seenHowToPlay", "1");
            k.onLoad(() => showHowToPlay(k, 0, true));
        }
    })
}

async function onStartFn(k, day) {
    if (starting) return;
    // midnight UTC passed since the choices were shown: they were yesterday's, so today's instead
    if (todayUTC() !== day) return k.go("title");
    starting = true;
    const allowed = await canStartToday();
    if (allowed === null) {
        showHiveClosed(k);
        starting = false; // they can try again
        return;
    }
    k.destroyAll("hiveClosed");
    // already has a score today (say, from another tab): their leaderboard instead
    slideOutLeft(k, () => k.go(allowed ? "game" : "leaderboard"));
}

// false: already has a score today
// null: the hive (server) can't be reached
async function canStartToday() {
    if (!(await loadLetters())) return null;
    try {
        await loadDictionary(); // words can't be checked without it
        // dev mode: play as a new player every time
        if (DEV) {
            await postJson("/api/dev/new-player");
            return true;
        }
        const { played } = await getJson("/api/me");
        return !played;
    } catch (err) {
        console.error("couldn't start today's game", err);
        return null;
    }
}

// a little bush in the bottom right. faded until a powerup is picked, then two bees fly in to
// pick it up, and it drifts left and right
function addStartButton(k, onStart) {
    const startGame = addTextBox(k, "Beegin", 306, colorPallete.green, colorPallete.white, { size: 12, font: "bitmgothic" }, [
        k.area(),
        k.opacity(0.4),
        k.z(1), // in front of the powerup's description, so its bees fly in over it
        "startGame",
        { ready: false },
    ], 1)
    // the text doesn't take the box's opacity, so give it its own
    startGame.children[0].use(k.opacity(0.4));
    // once addTextBox has sized the box to its text: more room around the text, its right edge
    // 8px in from the screen's, rounded into a bush
    k.onLoad(() => {
        startGame.width += 16;
        startGame.height += 4;
        startGame.radius = startGame.height / 2;
        startGame.pos.x = k.width() - startGame.width / 2 - 8;
        startGame.homeX = startGame.pos.x; // the drift's middle
    });

    // drifts a few pixels left and right, about every 3 seconds. stops once starting, so it can
    // slide out with everything else
    startGame.onUpdate(() => {
        if (startGame.ready && !starting) startGame.pos.x = startGame.homeX + k.wave(-4, 4, k.time() * 2);
    });

    startGame.onClick(() => {
        if (!startGame.ready || isPopupOpen(k)) return; // no powerup picked yet, or the credits are up
        k.play("start", { volume: 0.6 }); // a little quieter than the other sounds
        squash(k, startGame);
        startGame.wait(0.3, onStart);
    });
    return startGame
}

// the server couldn't be reached, so the game can't start
function showHiveClosed(k) {
    k.destroyAll("hiveClosed");
    addTextBox(k, "The hive can't be reached. Try again soon", 266, colorPallete.red, colorPallete.white, { width: 140 }, [
        k.outline(2, k.Color.fromHex(colorPallete.white)),
        "hiveClosed",
    ]);
}

// how far in from each end the bees grab the bush
const PERCH_INSET = 6;

// full opacity and clickable. the first time, the bees fly in to pick it up
function setStartReady(k, startGame) {
    if (!startGame.ready) addSignBees(k, startGame);
    startGame.ready = true;
    startGame.opacity = 1;
    for (const part of startGame.children) part.opacity = 1; // its text
}

// two bees fly in from off the right edge, one after the other, to grab the bush's top near
// each end, low enough to look like they're picking it up
function addSignBees(k, startGame) {
    const offRight = k.width() - startGame.pos.x + 10; // off screen, from the sign's middle
    for (const [i, side] of [1, -1].entries()) {
        const bee = startGame.add([
            k.sprite("bee", { anim: "fly", flipX: true }), // facing left (the sprite faces right)
            k.pos(offRight, -startGame.height / 2 - 20),
            k.anchor("bot"),
            k.timer(), // for flyBee
        ]);
        const perch = k.vec2(side * (startGame.width / 2 - PERCH_INSET), -startGame.height / 2 + 5);
        bee.wait(i * 0.2, () => flyBee(k, bee, perch, 0.8));
    }
}
