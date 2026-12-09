import { loadAssets } from "./assets.js";
import { k } from "./kaplay.js";
import { title } from "./scenes/title.js"
import { game } from "./scenes/game.js"
import { leaderboard } from "./scenes/leaderboard.js"
import { loadLetters } from "./objects/letters.js"
import { loadDictionary } from "./objects/dictionary.js"
import { getJson } from "./helpers.js"
import { DEV } from "./dev.js"

k.loadRoot("./"); // A good idea for Itch.io publishing later
loadAssets(k)
title(k)
game(k)
leaderboard(k)

// start fetching today's letters and the word lists as the page loads, so they're ready for Beegin
loadLetters();
loadDictionary().catch((err) => console.error("couldn't load the word lists", err));

// the music loops for the whole visit, across every screen, streaming as it plays. it starts as
// the page opens where the browser allows that; most only allow sound once the player has
// interacted with the page, so then it starts on their first tap, click or key instead. (the
// browser's own audio, not kaplay's music: kaplay doesn't say whether starting was blocked)
const music = new Audio("audio/WordyBeez.mp3");
music.loop = true;
music.volume = 0.5;
const startMusic = () => {
    removeEventListener("pointerdown", startMusic);
    removeEventListener("keydown", startMusic);
    music.play().catch((err) => console.error("couldn't start the music", err));
};
music.play().catch(() => {
    addEventListener("pointerdown", startMusic);
    addEventListener("keydown", startMusic);
});

// already played today: straight to the leaderboard
getJson("/api/me")
    .then(({ played }) => k.go(played && !DEV ? "leaderboard" : "title"))
    // server unreachable or out of date
    .catch((err) => {
        console.error("couldn't check if already played", err);
        k.go("title");
    });
