import "dotenv/config";
import { randomUUID } from "node:crypto";
import compression from "compression";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { createClient } from "redis";
import { createShuffledBag, BANNED_CHOICES, REQUIRED_CHOICES, LETTER_POINTS } from "./src/objects/letters.js";
import { POWERUPS, RULE_JAR } from "./src/objects/powerupList.js";

// the game's server: today's letters, players' names, and the daily leaderboards. words are
// checked and defined in the browser (src/objects/dictionary.js), never here.
//
// routes (who calls them → what they send back):
//   GET  /api/letters      title, before the game    → { letters: ["A", ...], rule, letter, powerups }
//   GET  /api/claims       title                     → { free }, if tomorrow's rule can still be claimed
//   POST /api/claims       game over (jar powerups)  { rule, letter } → { claimed }
//   GET  /api/me           page load, Start          → { name, played }
//   POST /api/name         first game over           { name } → { name }
//   POST /api/dev/new-player  dev mode Start (DEV=true only) → { ok }, with a fresh pid cookie
//   POST /api/result       game over                 { powerup (its id), words } → { ok }, checked against today's game
//   GET  /api/leaderboard  leaderboard               → { points, word, me }
//
// redis keys. the daily ones expire at midnight UTC, so each day starts empty:
//   names         hash        pid → name                              never expires
//   entries       hash        pid → today's entry (JSON):             daily
//                             { name, powerup (id), points, words: [{ points, tiles: [{ letter, trapped }] }] }
//   boardPoints   sorted set  pids, scored by total points            daily
//   boardWord     sorted set  pids, scored by best word's points      daily
//   dailyGame     string      today's bag and rule (JSON)             daily
//   dailyPowerups string      today's powerup options (JSON)          daily
//   claims:DATE   string      that day's rule and letter (JSON)       set the day before, 2 days
// dev mode requests use their own copy of each, prefixed "dev:" (see keysFor).
// pids stay on the server: nothing sent to a browser has anyone's pid in it

const NAME_MAX = 10; // same limit as the name input
const TOP = 100; // how many places a leaderboard sends
const ONE_DAY = 24 * 60 * 60; // in seconds
const ONE_YEAR = 365 * ONE_DAY; // the pid cookie's lifetime
// limits on what a result can hold, so a tampered request can't store anything huge
// the game's limits, for checking a result could have come from today's game
const ROUNDS = 5; // one word each, and Double Dip's one round of two
const START_TILES = 7; // the center and ring 1, plus Nectar's 1 or Drunk on Nectar's 2
const EXTRA_TILES = { nectar: 1, drunkNectar: 2 };
const NEW_TILES = 2 + 3 + 4 + 5; // rounds 2-5 each bring their number of tiles
const BOARD_SLOTS = 19; // no word is longer (except with Pollinate's repeats)
const TRAPPABLE = 7; // only the center and ring 1 can be surrounded
const POLLINATE_TILES = 3; // each usable twice in a word
const TRAPPED_POINTS = 10; // a trapped tile's extra points
const BOARD_CACHE_TIME = 5000; // ms a leaderboard's top 100 is reused before asking redis again


// ---- setup ----
// express runs these in order, top to bottom, for every request

const app = express();
// behind the host's https proxy: trust what it says about the request (https or not), so the pid
// cookie is marked Secure there
app.set("trust proxy", 1);
// gzips responses: the word lists are ~2MB, ~0.5MB zipped
app.use(compression());
// rate limits, per visitor (by ip: "trust proxy" above makes that the visitor's, not the host
// proxy's). a visitor over one gets a 429 until the minute's up. counted in this server's memory,
// so with several instances each counts on its own. off in dev mode, for quick testing
const DEV_SERVER = process.env.DEV === "true";
// every api request: a game makes a handful, and the leaderboard a few more as it's revisited
app.use("/api", rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => DEV_SERVER,
}));
// the ones that save something (a name, a result, tomorrow's claim): about once a day each
app.use(["/api/name", "/api/result", "/api/claims"], rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: (req) => DEV_SERVER || req.method === "GET",
}));

// parses a JSON request body (sent with Content-Type: application/json) into req.body.
// only the POST routes have a body, and none needs more than a few KB
app.use(express.json({ limit: "10kb" }));

// every visitor gets an anonymous id cookie, which is how we know who played today.
// before the routes, so they all have req.pid
app.use("/api", (req, res, next) => {
    const match = /(?:^|;\s*)pid=([\w-]+)/.exec(req.headers.cookie ?? "");
    req.pid = match?.[1];
    if (!req.pid) {
        req.pid = randomUUID();
        setPidCookie(res, req.pid);
    }
    next();
});

// dev mode requests (X-Dev header, only honored with DEV=true) get their own "dev:" copy of every
// redis key, so testing never touches the real day's players, boards, bag or claims
app.use("/api", (req, res, next) => {
    const dev = process.env.DEV === "true" && req.get("X-Dev") === "1";
    req.keys = keysFor(dev ? "dev:" : "");
    req.dev = dev;
    next();
});

// the redis keys a request uses
function keysFor(prefix) {
    return {
        names: `${prefix}names`,
        entries: `${prefix}entries`,
        boardPoints: `${prefix}boardPoints`,
        boardWord: `${prefix}boardWord`,
        dailyGame: `${prefix}dailyGame`,
        dailyPowerups: `${prefix}dailyPowerups`,
        claims: (daysAhead) => `${prefix}${claimsKey(daysAhead)}`,
    };
}

function setPidCookie(res, pid) {
    // Secure (only ever sent over https) when the page is on https
    const secure = res.req.secure ? "; Secure" : "";
    res.setHeader("Set-Cookie", `pid=${pid}; Max-Age=${ONE_YEAR}; Path=/; HttpOnly; SameSite=Lax${secure}`);
}

const redis = createClient({ url: process.env.REDIS_URL });
// a dropped connection reconnects on its own; without a listener, its error would crash the server
redis.on("error", (err) => console.error("redis", err.message));
await redis.connect();
// when today's keys expire: the next midnight UTC, in seconds
function nextMidnightUTC() {
    const now = new Date();
    const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    return Math.floor(midnight / 1000);
}

// the claims key for a UTC day: 0 for today, 1 for tomorrow
function claimsKey(daysAhead) {
    const date = new Date(Date.now() + daysAhead * ONE_DAY * 1000).toISOString().slice(0, 10);
    return `claims:${date}`;
}


// ---- today's game ----

// today's game: everyone gets the same shuffled bag, the same rule (one banned letter or one
// required letter) and the same powerup options
app.get("/api/letters", async (req, res) => {
    res.json(await todaysGame(req.keys));
});

// { letters, rule, letter, powerups }. it doesn't change all day, so once read it's kept in memory
// until midnight UTC instead of asking redis on every page load and result
const dailyGames = new Map(); // key → { game, expires (ms) }
async function todaysGame(keys) {
    const cached = dailyGames.get(keys.dailyGame);
    if (cached && Date.now() < cached.expires) return cached.game;
    const midnight = nextMidnightUTC();
    const game = await makeOnce(keys.dailyGame, () => makeToday(keys), midnight);
    // a key of its own, so a day made before powerups were picked here gets them too
    game.powerups = await makeOnce(keys.dailyPowerups, () => randomPowerups(game.rule), midnight);
    dailyGames.set(keys.dailyGame, { game, expires: midnight * 1000 });
    return game;
}

// a daily key's value. the first request of the day makes it (NX: only if no other request made
// it first, so two at once can't make different days)
async function makeOnce(key, make, midnight) {
    if (!(await redis.exists(key))) {
        await redis.set(key, JSON.stringify(await make()), { NX: true, EXAT: midnight });
    }
    return JSON.parse(await redis.get(key));
}

// the shuffled bag and the day's rule: { rule: "banned" or "required", letter }. the one claimed
// yesterday (Honey Pot Police, Honeymoon), or a random one
async function makeToday(keys) {
    const claimed = JSON.parse(await redis.get(keys.claims(0)) ?? "null");
    const { rule, letter } = claimed ?? randomRule();
    const letters = createShuffledBag();
    // the rule's letter is the center tile: it's trapped from the start, so it stays all game
    const i = letters.indexOf(letter);
    [letters[0], letters[i]] = [letters[i], letters[0]];
    return { letters, rule, letter };
}

// one random choice of each powerup: { stick, flower, jar } ids. the jar's is the one lifting
// today's rule (Pot of Gold, Golden Elixir) or a claim on tomorrow's (Honey Pot Police, Honeymoon),
// never the other day kind's
function randomPowerups(rule) {
    const random = (ids) => ids[Math.floor(Math.random() * ids.length)];
    const ids = (name) => Object.values(POWERUPS[name].choices).map((choice) => choice.id);
    return {
        stick: random(ids("stick")),
        flower: random(ids("flower")),
        jar: random([RULE_JAR[rule], "police", "honeymoon"]),
    };
}

function randomRule() {
    const rule = Math.random() < 0.5 ? "banned" : "required";
    const choices = rule === "banned" ? BANNED_CHOICES : REQUIRED_CHOICES;
    return { rule, letter: choices[Math.floor(Math.random() * choices.length)] };
}

// can tomorrow's rule still be claimed. the title only offers Honey Pot Police / Honeymoon while
// it can
app.get("/api/claims", async (req, res) => {
    res.json({ free: !(await redis.exists(req.keys.claims(1))) });
});

// Honey Pot Police (rule "banned") or Honeymoon ("required") sets tomorrow's rule and letter.
// only the first claim each day counts (NX), so only one of them can happen. the letter has to be
// one the random rule could pick too (BANNED_CHOICES, REQUIRED_CHOICES), so tomorrow stays playable
app.post("/api/claims", async (req, res) => {
    const rule = req.body?.rule;
    const letter = String(req.body?.letter ?? "").toUpperCase();
    const choices = { banned: BANNED_CHOICES, required: REQUIRED_CHOICES }[rule];
    if (!choices || !/^[A-Z]$/.test(letter) || !choices.includes(letter)) {
        return res.status(400).json({ error: "a rule, and a letter it allows" });
    }
    // kept 2 days: it's read when tomorrow's game is made, whenever that is tomorrow
    const set = await redis.set(req.keys.claims(1), JSON.stringify({ rule, letter }), { NX: true, EX: 2 * ONE_DAY });
    res.json({ claimed: set === "OK" });
});


// ---- players ----

// their name (null until they've picked one), and whether they've played today. today is played
// once a score is in: a game that never finished (disconnected, closed) doesn't count, so they
// can play it again
app.get("/api/me", async (req, res) => {
    const [name, played] = await Promise.all([
        redis.hGet(req.keys.names, req.pid),
        redis.hExists(req.keys.entries, req.pid),
    ]);
    res.json({ name, played: Boolean(played) });
});

// dev mode only (run the server with DEV=true): a fresh player id, so a test game is a new player
// with no name and no score today, making a new leaderboard entry
if (process.env.DEV === "true") {
    app.post("/api/dev/new-player", (req, res) => {
        setPidCookie(res, randomUUID());
        res.json({ ok: true });
    });
}

app.post("/api/name", async (req, res) => {
    const name = String(req.body?.name ?? "").trim().slice(0, NAME_MAX);
    if (!name) return res.status(400).json({ error: "name required" });
    await redis.hSet(req.keys.names, req.pid, name);
    res.json({ name });
});


// ---- results ----

// a finished game. one per player per day
app.post("/api/result", async (req, res) => {
    const { keys, pid } = req;
    const [game, name] = await Promise.all([todaysGame(keys), redis.hGet(keys.names, pid)]);
    const result = checkResult(game, req.body ?? {}, req.dev);
    if (!result) return res.status(400).json({ error: "not a result from today's game" });
    const entry = { name: name ?? "Bee", ...result };
    const saved = await saveEntry(req.keys, req.pid, entry);
    if (!saved) return res.status(403).json({ error: "already submitted" });
    res.json({ ok: true });
});

// { powerup, points, words } from what the client sent ({ powerup, words }), or null if it couldn't
// have come from today's game. words aren't looked up (that's the browser's job), but everything
// else is checked, and the points are worked out here from the tiles:
//   the powerup is one of today's options (dev mode: any, to test them all)
//   one word a round (Double Dip: one round of two), none delivered twice
//   each word's letters were all drawn today (Full Bloom: 1 changed letter, Pollinate: 3 repeats)
//   no more trapped tiles than can be, and today's banned / required letter rule kept
function checkResult(game, { powerup, words }, dev) {
    const { stick, flower, jar } = game.powerups;
    const options = dev ? Object.values(POWERUPS).flatMap(({ choices }) => Object.values(choices).map((c) => c.id))
        // the jar falls back to lifting the rule once tomorrow's rule is claimed
        : [stick, flower, jar, RULE_JAR[game.rule]];
    if (!options.includes(powerup)) return null;
    if (!Array.isArray(words) || words.length > ROUNDS + (powerup === "doubleDip" ? 1 : 0)) return null;
    const drawn = countLetters(game.letters.slice(0, START_TILES + (EXTRA_TILES[powerup] ?? 0) + NEW_TILES));
    const spare = { fullBloom: 1, pollinate: POLLINATE_TILES }[powerup] ?? 0;
    const spelled = new Set();
    const checked = [];
    for (const word of words) {
        const tiles = Array.isArray(word?.tiles) ? word.tiles : [];
        if (tiles.length === 0 || tiles.length > BOARD_SLOTS + spare) return null;
        if (!tiles.every((t) => /^[A-Z]$/.test(t?.letter))) return null;
        const letters = tiles.map((t) => t.letter).join("");
        if (spelled.has(letters)) return null;
        spelled.add(letters);
        if (!lettersFit(letters, drawn, spare)) return null;
        const trapped = tiles.filter((t) => t.trapped === true).length;
        if (trapped > TRAPPABLE + (powerup === "pollinate" ? POLLINATE_TILES : 0)) return null;
        if (game.rule === "banned" && powerup !== RULE_JAR.banned && letters.includes(game.letter)) return null;
        if (game.rule === "required" && powerup !== RULE_JAR.required && !letters.includes(game.letter)) return null;
        checked.push({
            points: tiles.reduce((sum, t) => sum + LETTER_POINTS[t.letter] + (t.trapped === true ? TRAPPED_POINTS : 0), 0),
            tiles: tiles.map((t) => ({ letter: t.letter, trapped: t.trapped === true })),
        });
    }
    return { powerup, points: checked.reduce((sum, w) => sum + w.points, 0), words: checked };
}

// how many of each letter: "ABA" → { A: 2, B: 1 }
function countLetters(letters) {
    const counts = {};
    for (const letter of letters) counts[letter] = (counts[letter] ?? 0) + 1;
    return counts;
}

// a word's letters are all among the drawn ones, with up to spare more than were drawn
function lettersFit(letters, drawn, spare) {
    const over = Object.entries(countLetters(letters))
        .reduce((sum, [letter, count]) => sum + Math.max(0, count - (drawn[letter] ?? 0)), 0);
    return over <= spare;
}

// adds the entry to today's entries and both boards, all at once. false if they already have one
// today (hSetNX only sets it if it isn't there, so two submits at once can't both get in)
async function saveEntry(keys, pid, entry) {
    const added = await redis.hSetNX(keys.entries, pid, JSON.stringify(entry));
    if (!added) return false;
    const bestWord = Math.max(0, ...entry.words.map((w) => w.points));
    const midnight = nextMidnightUTC();
    await redis.multi()
        .zAdd(keys.boardPoints, { score: entry.points, value: pid })
        .zAdd(keys.boardWord, { score: bestWord, value: pid })
        .expireAt(keys.entries, midnight)
        .expireAt(keys.boardPoints, midnight)
        .expireAt(keys.boardWord, midnight)
        .exec();
    // so they (and everyone after) see the new entry right away
    boardTops.delete(keys.boardPoints);
    boardTops.delete(keys.boardWord);
    return true;
}

// ---- leaderboard ----

// both boards, plus your own entry (null if you haven't played today)
app.get("/api/leaderboard", async (req, res) => {
    const { keys, pid } = req;
    const [points, word, me] = await Promise.all([
        getBoard(keys, keys.boardPoints, pid),
        getBoard(keys, keys.boardWord, pid),
        redis.hGet(keys.entries, pid),
    ]);
    res.json({ points, word, me: me ? JSON.parse(me) : null });
});

// a board's top 100 entries (each with its place, and me: true for yours), your own place
// (null if you're not on it), and how many are on it
async function getBoard(keys, key, pid) {
    const [board, rank] = await Promise.all([boardTop(keys, key), redis.zRevRank(key, pid)]);
    return {
        top: board.top.map(({ pid: entryPid, entry }, i) => ({ ...entry, place: i + 1, me: entryPid === pid })),
        place: rank === null ? null : rank + 1,
        total: board.total, // everyone on the board today, not just the top 100
    };
}

// a board's top 100 ({ pid, entry }, best first) and how many are on it. everyone asks for the
// same top 100, so it's read from redis at most every few seconds (or after a new entry) and
// shared, instead of once per leaderboard visit
const boardTops = new Map(); // key → { board (a promise of { top, total }), expires (ms) }
function boardTop(keys, key) {
    const cached = boardTops.get(key);
    if (cached && Date.now() < cached.expires) return cached.board;
    const board = readBoardTop(keys, key);
    boardTops.set(key, { board, expires: Date.now() + BOARD_CACHE_TIME });
    board.catch(() => boardTops.delete(key)); // a failed read isn't kept
    return board;
}

async function readBoardTop(keys, key) {
    const [top, total] = await Promise.all([
        redis.zRangeWithScores(key, 0, TOP - 1, { REV: true }),
        redis.zCard(key),
    ]);
    const entries = top.length ? await redis.hmGet(keys.entries, top.map((t) => t.value)) : [];
    return {
        top: top.map((t, i) => ({ pid: t.value, entry: JSON.parse(entries[i]) })).filter((t) => t.entry),
        total,
    };
}


// ---- serving the game ----
// last, so anything that isn't an /api route gets the built game's files

// vite names everything in assets/ by its contents (index-3f9a1c.js), so a changed file gets a new
// name and these can be cached for good. the rest (index.html, sprites, fonts) is checked each visit
app.use("/assets", express.static("dist/assets", { immutable: true, maxAge: "1y" }));
app.use(express.static("dist"));
app.listen(process.env.PORT || 3000);
