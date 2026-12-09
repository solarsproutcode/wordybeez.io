import { colorPallete } from "../config";
import { flyBee, addWoodBoard } from "../helpers";
import { isPopupOpen, showAbout } from "../objects/popup";
import { chosenPowerup } from "../objects/powerups";

export function addBackground(k) {
    k.destroyAll("background");
    k.add([
        k.sprite("background"),
        k.pos(0, 0),
        k.stay(), // stay is so new scenes don't clear this
        "background",
    ]);
    k.add([
        k.sprite("hive_header"),
        k.pos(0, 35),
        k.anchor("left"),
        k.stay(),
        "background"
    ]);
    k.add([
        k.text("WordyBeez", { size: 16, font: "04b30" }),
        k.pos(k.width()/2, 10),
        k.anchor("center"),
        k.color(colorPallete.darkBrown),
        k.stay(),
        "background"
    ]);
    addBee(k)
}

// a little wooden "About" sign hanging by two strings from the right end of the header's bark, on
// the title and the leaderboard (not part of the background, so the game doesn't have it).
// tapping it shows the credits
const BARK_BOTTOM = 23; // the bark's underside, right of the hive
const ABOUT_Y = 34;
export function addAboutSign(k) {
    const sign = addWoodBoard(k, "About", ABOUT_Y, { size: 8 }, [k.area(), "shrinksAway"]);
    k.onLoad(() => {
        // its right edge 6px in from the screen's (addWoodBoard has sized it by now)
        sign.pos.x = k.width() - 6 - sign.width / 2;
        // the strings, from the bark down to near each top corner
        for (const side of [-1, 1]) {
            sign.add([
                k.rect(1, ABOUT_Y - sign.height / 2 - BARK_BOTTOM),
                k.pos(side * (sign.width / 2 - 4), BARK_BOTTOM - ABOUT_Y),
                k.color(colorPallete.brown),
            ]);
        }
    });
    sign.onClick(() => {
        if (isPopupOpen(k)) return;
        k.play("knock");
        showAbout(k);
    });
    return sign;
}

// each stop on the bee's path
const BEE_START = [-6, 60];
const BEE_PATH = [
    { x: 50, y: 60, time: 1.6 },
    { x: 40, y: 35, time: 0.8 },
    { x: 80, y: 45, time: 0.8 },
    { x: 200, y: 70, time: 0.8 },
];

function addBee(k) {
    const b = k.add([
        k.sprite("bee", { anim: "fly" }),
        k.pos(...BEE_START),
        k.anchor("center"),
        k.timer(), // for flyBee
        k.stay(),
        "background"
    ]);
    flyBeePath(k, b, 0);
    return b
}

// flies hop i of the path, then the next. loops on the title screen until a powerup is chosen
function flyBeePath(k, b, i) {
    if (i === BEE_PATH.length) {
        // finished the path (off the right edge): once a powerup's chosen or we've left the title,
        // the bee is done
        if (chosenPowerup || k.getSceneName() !== "title") return b.destroy();
        b.pos = k.vec2(...BEE_START);
        i = 0;
    }
    const { x, y, time } = BEE_PATH[i];
    flyBee(k, b, k.vec2(x, y), time, () => flyBeePath(k, b, i + 1));
}
