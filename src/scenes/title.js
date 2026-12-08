import { colorPallete } from "../config";
import { addPowerups } from "../objects/powerups"
import { addTextBox, slideOutLeft } from "../helpers"
import { addBackground } from "./background"
import { loadLetters } from "../objects/hexagons"

// true once Start is pressed, button presses on powerups stop
let starting = false;

export function title(k) {
    return k.scene("title", () => {
        starting = false;
        addBackground(k)
        k.add([
            k.sprite("picnic"),
            k.pos(k.width()/2, 220),
            k.anchor("center"),
        ]);
        const startGame = addStartButton(k, () => onStartFn(k));
        addPowerups(k, {
            onSelect: () => setStartReady(startGame),
            sceneTransition: () => starting,
        })
    })
}

async function onStartFn(k) {
    if (starting) return;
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
        const res = await fetch("/api/start", { method: "POST" });
        return (await res.json()).allowed;
    } catch (err) {
        console.error("couldn't start today's game", err);
        return null;
    }
}

function addStartButton(k, onStart) {
    const startGame = addTextBox(k, "Start the Day", 300, colorPallete.red, colorPallete.white, { size: 16 }, [
        k.area(),
        k.outline(2, k.Color.fromHex(colorPallete.white)),
        k.opacity(0.4),
        "startGame",
        { ready: false },
    ], 1)
    // the text doesn't take the box's opacity, so give it its own
    startGame.children[0].use(k.opacity(0.4));

    startGame.onClick(() => {
        if (!startGame.ready) return; // no powerup picked yet
        startGame.tween(k.vec2(1.2, 0.8), k.vec2(1), 0.3, (s) => startGame.scale = s, k.easings.easeOutElastic);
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

// full opacity and clickable
function setStartReady(startGame) {
    startGame.ready = true;
    startGame.opacity = 1;
    startGame.children[0].opacity = 1;
}
