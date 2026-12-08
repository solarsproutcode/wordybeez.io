import "dotenv/config";
import { randomUUID } from "node:crypto";
import express from "express";
import { createClient } from "redis";
import { createShuffledBag } from "./src/objects/letters.js";
import wordList from "word-list-json";

// the game's server: today's letters, word checks, players' names, and the daily leaderboards.
//
// routes (who calls them → what they send back):
//   GET  /api/letters      title, before the game    → { letters: ["A", ...] }, today's 98 tiles
//   GET  /api/word/:word   game, on each tile tap    → { valid }
//   GET  /api/powerup      title                     → { available }, see the note there
//   GET  /api/me           page load, Start          → { name, played }
//   POST /api/name         first game over           { name } → { name }
//   POST /api/result       game over                 { points, powerup, word, words } → { ok }
//   GET  /api/leaderboard  leaderboard               → { points, word, me }
//
// redis keys. the daily ones expire at midnight UTC, so each day starts empty:
//   names         hash        pid → name                              never expires
//   entries       hash        pid → today's entry (JSON)              daily
//   boardPoints   sorted set  pids, scored by total points            daily
//   boardWord     sorted set  pids, scored by best word's points      daily
//   dailyLetters  string      today's shuffled bag, e.g. "QEAT..."     daily
//   dailyPot      string      set once the daily pot is claimed       daily

const NAME_MAX = 10; // same limit as the name input
const TOP = 100; // how many places a leaderboard sends
const ONE_YEAR = 365 * 24 * 60 * 60; // the pid cookie's lifetime, in seconds
// limits on what a result can hold, so a tampered request can't store anything huge
const MAX_TILES = 19; // the board has 19 slots, so no word is longer
const MAX_WORDS = 10; // one word per round, at most (5 rounds), with room to spare
const MAX_POWERUP_NAME = 20;
const MAX_POWERUP_TITLE = 40;
const MAX_TEXT = 200; // a powerup's description, or a word's definition


// ---- setup ----
// express runs these in order, top to bottom, for every request

const app = express();
// parses a JSON request body (sent with Content-Type: application/json) into req.body.
// only the POST routes have a body
app.use(express.json());

// every visitor gets an anonymous id cookie, which is how we know who played today.
// before the routes, so they all have req.pid
app.use("/api", (req, res, next) => {
    const match = /(?:^|;\s*)pid=([\w-]+)/.exec(req.headers.cookie ?? "");
    req.pid = match?.[1];
    if (!req.pid) {
        req.pid = randomUUID();
        res.setHeader("Set-Cookie", `pid=${req.pid}; Max-Age=${ONE_YEAR}; Path=/; HttpOnly; SameSite=Lax`);
    }
    next();
});

const redis = await createClient({ url: process.env.REDIS_URL }).connect();
const validWords = new Set(wordList); // every real word, lowercase, loaded once

// when today's keys expire: the next midnight UTC, in seconds
function nextMidnightUTC() {
    const now = new Date();
    const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    return Math.floor(midnight / 1000);
}


// ---- today's game ----

// today's letters: everyone gets the same shuffled bag. the first request of the day makes it
// (NX: only if no other request made it first, so two at once can't make different bags)
app.get("/api/letters", async (req, res) => {
    let letters = await redis.get("dailyLetters");
    if (!letters) {
        await redis.set("dailyLetters", createShuffledBag().join(""), { NX: true, EXAT: nextMidnightUTC() });
        letters = await redis.get("dailyLetters");
    }
    res.json({ letters: letters.split("") });
});

// is this a real word
app.get("/api/word/:word", (req, res) => {
    res.json({ valid: validWords.has(req.params.word.toLowerCase()) });
});

// the daily pot: the once-a-day jar powerups. not finished: nothing calls the POST yet, and the
// title reads `dailyPot` from the GET instead of `available`
app.get("/api/powerup", async (req, res) => {
    res.json({ available: !(await redis.exists("dailyPot")) });
});

app.post("/api/powerup", async (req, res) => {
    const claimed = await redis.set("dailyPot", "1", { NX: true, EXAT: nextMidnightUTC() });
    res.json({ allowed: claimed === "OK" });
});


// ---- players ----

// their name (null until they've picked one), and whether they've played today. today is played
// once a score is in: a game that never finished (disconnected, closed) doesn't count, so they
// can play it again
app.get("/api/me", async (req, res) => {
    res.json({
        name: await redis.hGet("names", req.pid),
        played: Boolean(await redis.hExists("entries", req.pid)),
    });
});

app.post("/api/name", async (req, res) => {
    const name = String(req.body?.name ?? "").trim().slice(0, NAME_MAX);
    if (!name) return res.status(400).json({ error: "name required" });
    await redis.hSet("names", req.pid, name);
    res.json({ name });
});


// ---- results ----

// a finished game. one per player per day
app.post("/api/result", async (req, res) => {
    const entry = await buildEntry(req.pid, req.body ?? {});
    const saved = await saveEntry(req.pid, entry);
    if (!saved) return res.status(403).json({ error: "already submitted" });
    res.json({ ok: true });
});

// today's entry from what the client sent: { points, powerup, word, words }, cleaned up,
// with each word's definition looked up
async function buildEntry(pid, body) {
    const word = cleanWord(body.word); // their best word
    const words = (Array.isArray(body.words) ? body.words : []).slice(0, MAX_WORDS).map(cleanWord);
    await Promise.all([word, ...words].map(async (w) => {
        w.definition = await lookupDefinition(w.tiles.map((t) => t.letter).join(""));
    }));
    return {
        name: (await redis.hGet("names", pid)) ?? "Bee",
        powerup: cleanPowerup(body.powerup),
        points: cleanPoints(body.points),
        word,
        words,
    };
}

// adds the entry to today's entries and both boards. false if they already have one today
// (hSetNX only sets it if it isn't there, so two submits at once can't both get in)
async function saveEntry(pid, entry) {
    const added = await redis.hSetNX("entries", pid, JSON.stringify(entry));
    if (!added) return false;
    await redis.zAdd("boardPoints", { score: entry.points, value: pid });
    await redis.zAdd("boardWord", { score: entry.word.points, value: pid });
    const midnight = nextMidnightUTC();
    for (const key of ["entries", "boardPoints", "boardWord"]) {
        await redis.expireAt(key, midnight);
    }
    return true;
}

// a delivered word: { points, tiles: [{ letter, trapped }] }
function cleanWord(word) {
    const tiles = Array.isArray(word?.tiles) ? word.tiles : [];
    return {
        points: cleanPoints(word?.points),
        tiles: tiles.slice(0, MAX_TILES).map((t) => ({ letter: String(t.letter).slice(0, 1), trapped: Boolean(t.trapped) })),
    };
}

// the powerup they picked: { name, title, description }
function cleanPowerup(powerup) {
    return {
        name: String(powerup?.name ?? "").slice(0, MAX_POWERUP_NAME),
        title: String(powerup?.title ?? "").slice(0, MAX_POWERUP_TITLE),
        description: String(powerup?.description ?? "").slice(0, MAX_TEXT),
    };
}

// a whole number, 0 or more
function cleanPoints(points) {
    return Math.max(0, Math.floor(Number(points) || 0));
}

// the first definition from the free dictionary api: { partOfSpeech, text }, or null if it
// has none or doesn't answer within 3 seconds
async function lookupDefinition(word) {
    if (!word) return null;
    try {
        const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
        if (!res.ok) return null;
        const [first] = await res.json();
        const meaning = first?.meanings?.[0];
        const text = meaning?.definitions?.[0]?.definition;
        return text ? { partOfSpeech: meaning.partOfSpeech, text: text.slice(0, MAX_TEXT) } : null;
    } catch {
        return null;
    }
}


// ---- leaderboard ----

// both boards, plus your own entry (null if you haven't played today)
app.get("/api/leaderboard", async (req, res) => {
    const me = await redis.hGet("entries", req.pid);
    res.json({
        points: await getBoard("boardPoints", req.pid),
        word: await getBoard("boardWord", req.pid),
        me: me ? JSON.parse(me) : null,
    });
});

// a board's top 100 entries (each with its place, and me: true for yours), your own place
// (null if you're not on it), and how many are on it
async function getBoard(key, pid) {
    const top = await redis.zRangeWithScores(key, 0, TOP - 1, { REV: true });
    const entries = top.length ? await redis.hmGet("entries", top.map((t) => t.value)) : [];
    const rank = await redis.zRevRank(key, pid);
    return {
        top: top.map((t, i) => ({ ...JSON.parse(entries[i]), place: i + 1, me: t.value === pid })),
        place: rank === null ? null : rank + 1,
        total: await redis.zCard(key), // everyone on the board today, not just the top 100
    };
}


// ---- serving the game ----
// last, so anything that isn't an /api route gets the built game's files

app.use(express.static("dist"));
app.listen(process.env.PORT || 3000);
