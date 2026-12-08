// standard English Scrabble tile counts
const LETTER_COUNTS = {
    A: 9, B: 2, C: 2, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9,
    J: 1, K: 1, L: 4, M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6,
    S: 4, T: 6, U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1,
};

// standard English Scrabble points per letter
export const LETTER_POINTS = {
    A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1,
    J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1,
    S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

export function createBag() {
    const bag = [];
    for (const [letter, count] of Object.entries(LETTER_COUNTS)) {
        for (let i = 0; i < count; i++) {
            bag.push(letter);
        }
    }
    return bag;
}

// Fisher-Yates shuffle. the server makes one a day: today's letters
export function createShuffledBag() {
    const bag = createBag();
    for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
}


// ---- today's letters, in the browser ----
// (the server imports this file too, but never calls these)

let todayLetters = [];

// the letter for the nth tile of the game ("" if there are no letters)
export function letterAt(n) {
    return todayLetters[n] ?? "";
}

// resolves true once today's letters are in. without them the game can't be played, so the
// title waits on this. main.js starts it as the page loads; a failed fetch is tried again
// on the next call
let lettersLoad = null;
export function loadLetters() {
    lettersLoad ??= fetchLetters().then((ok) => {
        if (!ok) lettersLoad = null; // forget the failure, so the next call tries again
        return ok;
    });
    return lettersLoad;
}

async function fetchLetters() {
    try {
        const res = await fetch("/api/letters");
        const body = await res.json();
        todayLetters = Array.isArray(body.letters) ? body.letters : [];
        return todayLetters.length > 0;
    } catch (err) {
        console.error("couldn't load today's letters", err);
        return false;
    }
}
