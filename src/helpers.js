import { colorPallete } from "./config";

// slides everything but the background off to the left, then calls onDone.
// the title uses it to leave for the game, and the game to leave for the leaderboard
export function slideOutLeft(k, onDone) {
    const duration = 0.5;
    const stagger = 0.15;
    const startDelay = 0.4;
    const objs = k.get("*").filter((obj) => obj.has("pos") && !obj.is("background"));
    for (const obj of objs) {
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

// a small red tag with white text and a white outline, at full size (no pop in), added to parent
// at its 0, 0 (set its pos after). extraComps adds more components, e.g. k.rotate(-8)
export function addRedTag(k, parent, text, size, extraComps = []) {
    return addTextBox(k, text, 0, colorPallete.red, colorPallete.white, { size }, [
        k.outline(1, k.Color.fromHex(colorPallete.white)),
        ...extraComps,
    ], 1, 0, parent);
}

// a quick squash and spring back, for something just pressed. obj needs k.timer()
export function squash(k, obj) {
    obj.tween(k.vec2(1.2, 0.8), k.vec2(1), 0.3, (s) => obj.scale = s, k.easings.easeOutElastic);
}

// ---- talking to the server ----

export async function getJson(url) {
    return (await fetch(url)).json();
}

export async function postJson(url, body) {
    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    return res.json();
}
