// dev mode, for testing: open the game with ?dev (e.g. localhost:3001/?dev). only on the vite dev
// server, never in a built game. in dev mode:
//   - the "already played today" check is skipped, so you can play again and again
//   - each Start makes you a new player (a fresh id from the server), so you're asked for a name
//     and get a new leaderboard entry. the server needs DEV=true for this
//   - tapping the selected powerup again steps through its 4 choices, to test each one
//   - every request says it's dev mode (devHeaders), so the server keeps it all in its own "dev:"
//     copy of the day: test games, names, boards and claims never touch the real day
// (server.js imports letters.js, which imports this, so it checks it's in a browser first)
export const DEV = Boolean(import.meta.env?.DEV) && typeof location !== "undefined"
    && new URLSearchParams(location.search).has("dev");

// headers for every request to the server
export const devHeaders = DEV ? { "X-Dev": "1" } : {};
