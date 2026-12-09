import { colorPallete } from "../config";
import { addTextBox } from "../helpers";

// a popup of letter buttons over everything: Full Bloom picks a tile's new letter with it, and
// Honey Pot Police / Honeymoon pick tomorrow's banned / required letter

export const ALPHABET = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const COLUMNS = 7;
const SPACING = 24; // between the buttons' centers

// shows prompt above the letters, and resolves with the letter tapped
export function pickLetter(k, prompt, letters) {
    return new Promise((resolve) => {
        const rows = Math.ceil(letters.length / COLUMNS);
        const top = k.height() / 2 - (rows - 1) * SPACING / 2; // the grid centered on the screen
        // shades the screen behind the letters
        k.add([
            k.rect(k.width(), k.height()),
            k.color(colorPallete.darkBrown),
            k.opacity(0.4),
            k.z(20),
            "letterPicker",
        ]);
        addTextBox(k, prompt, top - SPACING, colorPallete.red, colorPallete.white, {}, [
            k.outline(2, k.Color.fromHex(colorPallete.white)),
            k.z(21),
            "letterPicker",
        ]);
        letters.forEach((letter, i) => {
            const row = Math.floor(i / COLUMNS);
            const column = i % COLUMNS;
            // each row centered, so a short last row sits in the middle
            const inRow = Math.min(COLUMNS, letters.length - row * COLUMNS);
            const x = k.width() / 2 + (column - (inRow - 1) / 2) * SPACING;
            const button = addTextBox(k, letter, top + row * SPACING, colorPallete.lightYellow, colorPallete.darkBrown, { size: 16 }, [
                k.area(),
                k.outline(1, k.Color.fromHex(colorPallete.brown)),
                k.z(21),
                "letterPicker",
            ], 0, x);
            button.onClick(() => {
                k.play("knock");
                k.destroyAll("letterPicker");
                resolve(letter);
            });
        });
    });
}

// while it's up, the tiles underneath ignore clicks
export function isLetterPickerOpen(k) {
    return k.get("letterPicker").length > 0;
}
