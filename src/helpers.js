import { colorPallete } from "./config";
import { devHeaders } from "./dev";

// slides everything but the background off to the left, then calls onDone.
// the title uses it to leave for the game, and the game to leave for the leaderboard
export function slideOutLeft(k, onDone) {
    const duration = 0.5;
    const stagger = 0.15;
    const startDelay = 0.4;
    const objs = k.get("*").filter((obj) => obj.has("pos") && !obj.is("background"));
    for (const obj of objs) {
        // pieces on the header, which stays (the About sign, DEV), shrink away instead
        if (obj.is("shrinksAway")) {
            k.tween(obj.scale, k.vec2(0), 0.25, (s) => obj.scale = s, k.easings.easeInBack).onEnd(() => obj.destroy());
            continue;
        }
        // the title's start button leaves last
        const delay = obj.is("startGame")
            ? startDelay
            // left most will be less delay, right will be more
            : k.clamp(obj.pos.x / k.width(), 0, 1) * stagger;
        k.wait(delay, () => {
            const startX = obj.pos.x;
            // ensure all objs move at same speed
            const endX = startX - k.width() - (obj.width ?? 0);
            k.tween(startX, endX, duration, (x) => obj.pos.x = x, k.easings.easeInBack);
        });
    }
    k.wait(duration + startDelay, onDone);
}

// flies the bee to target over `time` seconds, then calls onDone. the bee needs k.timer()
export function flyBee(k, bee, target, time, onDone = () => {}) {
    bee.tween(bee.pos, target, time, (p) => bee.pos = p, k.easings.easeInOutSine).onEnd(onDone);
}

// parent: what the box is added to, k for the scene or a game object to move with
export function addTextBox(k, text, y, color1, color2, textOptions = {}, extraComps = [], startScale = 0, x = k.width() / 2, parent = k) {
    const box = parent.add([
        k.rect(0, 0, { radius: 2 }),
        k.pos(x, y),
        k.anchor("center"),
        k.color(color1),
        k.scale(startScale),
        k.timer(),
        ...extraComps // extra components and tags, e.g. k.area(), "selected"
    ]);
    const label = box.add([
        k.text(text, {
            size: 12,
            font: "yoster",
            align: "center",
            ...textOptions
        }),
        k.anchor("center"),
        k.color(color2),
    ]);
    k.onLoad(() => {
        box.width = label.width + 8;
        box.height = label.height + 4;
    });

    // Pops in, overshooting with easeOutBack
    if (startScale < 1) {
        box.tween(startScale, 1, 0.25, (s) => box.scale = k.vec2(s), k.easings.easeOutBack);
    }
    return box;
}

// a honey colored button: golden, with brown text and a thin brown edge. pops in unless
// pop is false (e.g. inside a popup, which pops in itself). x and parent as for addTextBox
export function addHoneyButton(k, text, y, { size = 12, pop = true, x, parent = k, extraComps = [] } = {}) {
    return addTextBox(k, text, y, colorPallete.yellow, colorPallete.brown, { size, font: "bitmgothic" }, [
        k.area(),
        k.outline(1, k.Color.fromHex(colorPallete.brown)),
        ...extraComps,
    ], pop ? 0 : 1, x, parent);
}

// a small red tag with white text and a white outline, at full size (no pop in), added to parent
// at its 0, 0 (set its pos after). extraComps adds more components, e.g. k.rotate(-8)
export function addRedTag(k, parent, text, size, extraComps = []) {
    return addTextBox(k, text, 0, colorPallete.red, colorPallete.white, { size }, [
        k.outline(1, k.Color.fromHex(colorPallete.white)),
        ...extraComps,
    ], 1, 0, parent);
}

// parchment on an unrolled scroll: a light brown box with an aged brown edge and a rolled end on
// each side. same arguments as addTextBox (extraComps adds more, e.g. k.area(), k.rotate(-2))
export function addScroll(k, text, y, textOptions = {}, extraComps = []) {
    const scroll = addTextBox(k, text, y, colorPallete.lightBrown, colorPallete.darkBrown, textOptions, [
        k.outline(2, k.Color.fromHex(colorPallete.brown)),
        ...extraComps,
    ]);
    // once addTextBox has sized the box to its text
    k.onLoad(() => {
        for (const side of [-1, 1]) {
            scroll.add([
                k.rect(5, scroll.height + 8, { radius: 2 }),
                k.pos(side * scroll.width / 2, 0),
                k.anchor("center"),
                k.color(colorPallete.hazel),
                k.outline(1, k.Color.fromHex(colorPallete.brown)),
            ]);
        }
    });
    return scroll;
}

// wood's shades: the board, its grain (and how strong), and its outline. text is always dark brown
//   medium: the game's notes and prompts, and the powerup's serving board
//   light: on the leaderboard's cupboard, for your own score's buttons
//   dark: on the cupboard, for its hanging shelf tags (dark brown text reads best on it, 4.75:1)
const WOOD = {
    light: { wood: colorPallete.lightBrown, grain: colorPallete.hazel, grainOpacity: 1, outline: colorPallete.brown },
    medium: { wood: colorPallete.hazel, grain: colorPallete.brown, grainOpacity: 1, outline: colorPallete.brown },
    dark: { wood: colorPallete.brown, grain: colorPallete.darkBrown, grainOpacity: 0.35, outline: colorPallete.darkBrown },
};

// a wooden board with grain, rounded corners and dark brown text, in a shade from WOOD. same
// arguments as addTextBox after its colors, then the shade
export function addWoodBoard(k, text, y, textOptions = {}, extraComps = [], startScale = 0, x = k.width() / 2, parent = k, shade = "medium") {
    const { wood, grain, grainOpacity, outline } = WOOD[shade];
    const board = addTextBox(k, text, y, wood, colorPallete.darkBrown, textOptions, [
        k.outline(1, k.Color.fromHex(outline)),
        ...extraComps,
    ], startScale, x, parent);
    board.radius = 4;
    k.onLoad(() => addWoodGrain(k, board, grainOpacity, grain)); // once addTextBox has sized it
    return board;
}

// makes a sized box look like wood: grain streaks behind its text.
// opacity: lower for a faded sign (raise each part's opacity once it's shown). color: the
// grain's, darker than the wood
function addWoodGrain(k, sign, opacity = 1, color = colorPallete.hazel) {
    const w = sign.width;
    const h = sign.height;
    // a sign hanging from its top edge (anchor "top") has its middle half its height below its pos
    const middle = sign.anchor === "top" ? h / 2 : 0;
    // where each streak starts and ends across the sign, and how far down it (shares of the
    // width and height, from the middle)
    for (const [from, to, down] of [[-0.45, -0.1, -0.28], [0.05, 0.42, -0.28], [-0.38, 0.3, 0.3]]) {
        sign.add([
            k.rect((to - from) * w, 1),
            k.pos(from * w, middle + down * h),
            k.color(color),
            k.opacity(opacity),
            k.z(-1), // behind the text
        ]);
    }
}

// a quick squash and spring back, for something just pressed. obj needs k.timer()
export function squash(k, obj) {
    obj.tween(k.vec2(1.2, 0.8), k.vec2(1), 0.3, (s) => obj.scale = s, k.easings.easeOutElastic);
}

// ---- talking to the server ----

export async function getJson(url) {
    return (await fetch(url, { headers: devHeaders })).json();
}

export async function postJson(url, body) {
    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...devHeaders },
        body: JSON.stringify(body),
    });
    return res.json();
}
