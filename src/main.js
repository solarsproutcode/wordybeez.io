import { loadAssets } from "./assets.js";
import { k } from "./kaplay.js";
import { title } from "./scenes/title.js"
import { game } from "./scenes/game.js"
import { leaderboard } from "./scenes/leaderboard.js"
import { loadLetters } from "./objects/letters.js"

k.loadRoot("./"); // A good idea for Itch.io publishing later
const todaySeed = Number(new Date().toISOString().slice(0, 10).replaceAll("-", ""));
k.randSeed(todaySeed);
loadAssets(k)
title(k)
game(k)
leaderboard(k)

// start fetching today's letters as the page loads, so they're ready for Start
loadLetters();

// already played today: straight to the leaderboard
fetch("/api/me")
    .then((res) => res.json())
    .then(({ played }) => k.go(played ? "leaderboard" : "title"))
    // server unreachable or out of date
    .catch((err) => {
        console.error("couldn't check if already played", err);
        k.go("title");
    });
