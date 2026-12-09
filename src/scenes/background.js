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

// the bee's flights on the title, taken in turn: where each starts (off screen) and its stops.
// the bee faces the way it's flying
const BEE_FLIGHTS = [
    // in from the left, a loop by the hive, out the right
    {
        start: [-6, 60],
        stops: [
            { x: 50, y: 60, time: 1.6 },
            { x: 40, y: 35, time: 0.8 },
            { x: 80, y: 45, time: 0.8 },
            { x: 200, y: 70, time: 0.8 },
        ],
    },
    // in from the right to the hive's door, then over to the flowers, then out the left
    {
        start: [186, 40],
        stops: [
            { x: 120, y: 62, time: 1.2 },
            { x: 91, y: 50, time: 0.8 },
            { x: 91, y: 50, time: 0.6 }, // resting at the door
            { x: 28, y: 36, time: 1.2 },
            { x: 28, y: 36, time: 0.6 }, // resting on the flowers
            { x: -10, y: 60, time: 0.8 },
        ],
    },
    // bobbing up and down across the screen without stopping, left to right (wave: it keeps a
    // steady speed across, easing only up and down, so it never pauses at a stop)
    {
        start: [-6, 55],
        wave: true,
        stops: [
            { x: 28, y: 75, time: 0.6 },
            { x: 62, y: 55, time: 0.6 },
            { x: 96, y: 75, time: 0.6 },
            { x: 130, y: 55, time: 0.6 },
            { x: 164, y: 75, time: 0.6 },
            { x: 198, y: 55, time: 0.6 },
        ],
    },
];

function addBee(k) {
    const b = k.add([
        k.sprite("bee", { anim: "fly" }),
        k.pos(...BEE_FLIGHTS[0].start),
        k.anchor("center"),
        k.timer(), // for flyBee
        k.stay(),
        "background"
    ]);
    flyBeePath(k, b, 0, 0);
    return b
}

// flies stop i of a flight, then the next. after each flight comes the next one, on the title
// screen until a powerup is chosen
function flyBeePath(k, b, flight, i) {
    if (i === BEE_FLIGHTS[flight].stops.length) {
        // finished the flight (off screen): once a powerup's chosen or we've left the title, the
        // bee is done
        if (chosenPowerup || k.getSceneName() !== "title") return b.destroy();
        flight = (flight + 1) % BEE_FLIGHTS.length;
        b.pos = k.vec2(...BEE_FLIGHTS[flight].start);
        i = 0;
    }
    const { x, y, time } = BEE_FLIGHTS[flight].stops[i];
    if (x !== b.pos.x) b.flipX = x < b.pos.x; // faces the way it's going (resting: as it was)
    const next = () => flyBeePath(k, b, flight, i + 1);
    if (BEE_FLIGHTS[flight].wave) {
        b.tween(b.pos.x, x, time, (v) => b.pos.x = v, k.easings.linear);
        b.tween(b.pos.y, y, time, (v) => b.pos.y = v, k.easings.easeInOutSine).onEnd(next);
    } else {
        flyBee(k, b, k.vec2(x, y), time, next);
    }
}
