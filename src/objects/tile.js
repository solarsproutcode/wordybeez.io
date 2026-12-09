import { colorPallete } from "../config";

// the dark brown letter on a tile, with a light yellow outline: 4 copies shifted 1px
// diagonally underneath it. centered on whole pixels so it stays crisp. each copy is tagged
// "letter", so the letter can be swapped (Full Bloom)
export function addLetter(k, hex, letter) {
    const font = { size: 16, font: "yoster" };
    const { width, height } = k.formatText({ text: letter, ...font });
    const spareX = (hex.width - width) / 2;
    const spareY = (hex.height - height) / 2;
    const center = k.vec2(Math.floor(spareX) - spareX, Math.ceil(spareY) - spareY);
    const outline = colorPallete.lightYellow;
    const copies = [[-1, -1, outline], [1, -1, outline], [-1, 1, outline], [1, 1, outline], [0, 0, colorPallete.darkBrown]];
    for (const [dx, dy, color] of copies) {
        hex.add([
            k.text(letter, font),
            k.pos(center.add(dx, dy)),
            k.anchor("center"),
            k.color(color),
            "letter",
        ]);
    }
}

// a saved word as tiles (trapped ones red), zigzagging like the word in game. centered on x, y,
// up to maxScale, smaller if needed to fit maxWidth. the leaderboard's shelves and popup use it.
// returns the tiles added
export function addWordTiles(k, parent, tiles, x, y, maxWidth, maxScale) {
    if (tiles.length === 0) return [];
    const { width: w, height: h } = k.getSprite("hexagon").data;
    const fullWidth = w * (1 + 0.75 * (tiles.length - 1));
    const scale = Math.min(maxScale, maxWidth / fullWidth);
    const left = x - fullWidth * scale / 2;
    return tiles.map((tile, i) => {
        const hex = parent.add([
            k.sprite(tile.trapped ? "hexagon2" : "hexagon"),
            k.pos(left + (w / 2 + i * w * 0.75) * scale, y + (i % 2 === 0 ? 1 : -1) * h / 4 * scale),
            k.anchor("center"),
            k.scale(scale),
        ]);
        addLetter(k, hex, tile.letter);
        return hex;
    });
}
