import { colorPallete } from "./config";

// i = the item's index
export function addIdleAnim(k, item, i) {
    item.baseY = item.pos.y;
    item.bobAmount = 1;

    // float 1.5 pixels up and down
    // item is offset by i for randomness
    item.onUpdate(() => {
        item.pos.y = item.baseY + Math.sin(k.time() * 2.5 + i * 2) * 1.5 * item.bobAmount;
    });
}

// changes to either 0 or 1, easing in between
export function setBobbing(k, item, on) {
    item.bobTween?.cancel();
    item.bobTween = item.tween(item.bobAmount, on ? 1 : 0, 0.15,
        (v) => item.bobAmount = v, k.easings.easeOutQuad); // easeOutQuad quick first then slow
}

export function addHighlight(k, item) {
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
