import "dotenv/config";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { encodeShareCode } from "@wgames/shared";
import pg from "pg";

/**
 * Runs against a live API and its database:
 *   npm run test:e2e   (scripts/e2e.ts starts it on the wgames_test database)
 * The database is only read, to know the answers the API keeps to itself.
 */

const API = process.env["API_URL"] ?? "http://localhost:8080/api/v1";
const db = new pg.Pool({ connectionString: process.env["DB_LOCAL_URL"] });
after(() => db.end());

type Reply = { status: number; body: any };

/** Somewhere on the internet: the CI API trusts the loopback proxy, so each player gets its own rate limits. */
const randomIp = () => `10.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;

/** A browser stand-in: keeps its cookies, and a Bearer token once signed in. */
class Player {
    private readonly cookies = new Map<string, string>();
    token: string | null = null;
    userId = "";

    constructor(private readonly ip = randomIp()) {}

    async call(method: string, path: string, body?: unknown): Promise<Reply> {
        const headers: Record<string, string> = { "Content-Type": "application/json", "X-Forwarded-For": this.ip };
        if (this.cookies.size) headers["Cookie"] = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
        if (this.token) headers["Authorization"] = `Bearer ${this.token}`;

        const response = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
        for (const cookie of response.headers.getSetCookie()) {
            const [pair] = cookie.split(";");
            const [name, value] = pair!.split("=");
            if (value) this.cookies.set(name!, value);
            else this.cookies.delete(name!);
        }
        return { status: response.status, body: await response.json() };
    }

    cookie(name: string): string | undefined {
        return this.cookies.get(name);
    }

    setCookie(name: string, value: string): void {
        this.cookies.set(name, value);
    }

    start(slug: string, language: string = "fr") {
        return this.call("POST", `/games/${slug}/sessions`, { language });
    }

    guess(sessionId: string, guess: string) {
        return this.call("POST", `/sessions/${sessionId}/guesses`, { guess });
    }
}

const errorCode = (reply: Reply) => reply.body.errors?.[0]?.code;

async function answerOf(sessionId: string): Promise<string> {
    const { rows } = await db.query<{ answer: string }>("SELECT state->>'answer' AS answer FROM game_sessions WHERE id = $1", [sessionId]);
    return rows[0]!.answer;
}

/** Valid words of the answer's length that are not the answer, in a stable order. */
async function wrongWords(answer: string, language = "fr", count = 1, extra = ""): Promise<string[]> {
    const { rows } = await db.query<{ word: string }>(
        `SELECT word FROM words WHERE game_type = 'lexiq' AND language = $1 AND length = $2 AND word <> $3 ${extra} ORDER BY word LIMIT $4`,
        [language, answer.length, answer, count],
    );
    return rows.map(row => row.word);
}

const uniqueName = (tag: string) => `${tag} ${Math.floor(Math.random() * 1e9)}`;

const uniqueEmail = (tag: string) => `e2e_${tag}_${Date.now()}_${Math.floor(Math.random() * 1e6)}@test.dev`;

describe("auth", () => {
    const player = new Player();
    const email = uniqueEmail("auth");
    const password = "Correct-Horse-9";

    it("registers and sets the refresh cookie", async () => {
        const reply = await player.call("POST", "/auth/register", { email, password, displayName: "E2E" });
        assert.equal(reply.status, 201);
        assert.equal(reply.body.data.user.role, "USER");
        assert.ok(reply.body.data.accessToken);
        assert.ok(player.cookie("rt"));
    });

    it("refuses the same email twice", async () => {
        const reply = await new Player().call("POST", "/auth/register", { email, password, displayName: "E2E again" });
        assert.equal(reply.status, 409);
    });

    it("refuses a wrong password with the same answer as an unknown email", async () => {
        const wrongPassword = await new Player().call("POST", "/auth/login", { email, password: "Wrong-Horse-9" });
        const unknownEmail = await new Player().call("POST", "/auth/login", { email: uniqueEmail("nobody"), password });
        assert.equal(wrongPassword.status, 400);
        assert.equal(errorCode(wrongPassword), "INVALID_CREDENTIALS");
        assert.deepEqual(wrongPassword.body.errors, unknownEmail.body.errors);
    });

    it("logs in and reads the profile with the access token", async () => {
        const login = await player.call("POST", "/auth/login", { email, password });
        assert.equal(login.status, 200);
        player.token = login.body.data.accessToken;

        const me = await player.call("GET", "/auth/me");
        assert.equal(me.status, 200);
        assert.equal(me.body.data.email, email);
    });

    it("rotates the refresh token and refuses an old one once its replacement was used", async () => {
        const stale = new Player();
        stale.setCookie("rt", player.cookie("rt")!);

        const refreshed = await player.call("POST", "/auth/refresh");
        assert.equal(refreshed.status, 200);
        assert.ok(refreshed.body.data.accessToken);
        assert.equal((await player.call("POST", "/auth/refresh")).status, 200);

        assert.equal((await stale.call("POST", "/auth/refresh")).status, 401);
    });

    it("keeps the session when the answer to a refresh was lost", async () => {
        // The page closed before the new cookie arrived: the browser still holds the old one.
        const lost = new Player();
        lost.setCookie("rt", player.cookie("rt")!);
        assert.equal((await player.call("POST", "/auth/refresh")).status, 200);

        assert.equal((await lost.call("POST", "/auth/refresh")).status, 200);
        assert.equal((await lost.call("POST", "/auth/refresh")).status, 200);
        player.setCookie("rt", lost.cookie("rt")!);
    });

    it("keeps both tabs signed in when one reuses the token the other just rotated", async () => {
        const otherTab = new Player();
        otherTab.setCookie("rt", player.cookie("rt")!);
        assert.equal((await player.call("POST", "/auth/refresh")).status, 200);

        assert.equal((await otherTab.call("POST", "/auth/refresh")).status, 200);
        assert.equal((await player.call("POST", "/auth/refresh")).status, 200);
    });

    it("ends the whole session when an old token comes back after its replacement was used", async () => {
        const thief = new Player();
        thief.setCookie("rt", player.cookie("rt")!);
        assert.equal((await player.call("POST", "/auth/refresh")).status, 200);
        assert.equal((await player.call("POST", "/auth/refresh")).status, 200);
        await db.query(
            `UPDATE refresh_tokens SET revoked_at = NOW() - INTERVAL '1 minute'
             WHERE revoked_at IS NOT NULL AND user_id = (SELECT id FROM users WHERE email = $1)`,
            [email],
        );

        assert.equal((await thief.call("POST", "/auth/refresh")).status, 401);
        assert.equal((await player.call("POST", "/auth/refresh")).status, 401);
    });

    it("revokes the refresh token on logout, server side", async () => {
        const device = new Player();
        await device.call("POST", "/auth/login", { email, password });
        const copy = new Player();
        copy.setCookie("rt", device.cookie("rt")!);

        assert.equal((await device.call("POST", "/auth/logout")).status, 200);
        assert.equal((await copy.call("POST", "/auth/refresh")).status, 401);
    });

    it("refuses a session route without any player", async () => {
        const reply = await new Player().call("GET", "/sessions/00000000-0000-0000-0000-000000000000");
        assert.equal(reply.status, 401);
    });
});

describe("guests", () => {
    it("lists games without creating a guest", async () => {
        const visitor = new Player();
        const reply = await visitor.call("GET", "/games");
        assert.equal(reply.status, 200);
        assert.ok(reply.body.data.length > 0);
        assert.equal(visitor.cookie("gid"), undefined);
    });

    it("renews the guest cookie while the guest plays", async () => {
        const guest = new Player();
        await guest.start("lexiq-free-5");
        const first = guest.cookie("gid");
        // Token times have a one-second precision.
        await new Promise((resolve) => setTimeout(resolve, 1100));
        await guest.call("GET", "/games/today?language=fr");
        assert.notEqual(guest.cookie("gid"), first);
    });

    it("never signs an account in through the guest cookie", async () => {
        const account = new Player();
        const registered = await account.call("POST", "/auth/register", {
            email: uniqueEmail("gid"),
            password: "Correct-Horse-9",
            displayName: "Not a guest",
        });
        const forger = new Player();
        forger.setCookie("gid", registered.body.data.accessToken);
        const reply = await forger.call("GET", "/sessions/00000000-0000-0000-0000-000000000000");
        assert.equal(reply.status, 401);
    });

    it("keeps a guest's games when they register", async () => {
        const guest = new Player();
        const started = await guest.start("lexiq-free-5");
        assert.ok(guest.cookie("gid"));
        const sessionId = started.body.data.id;

        const registered = await guest.call("POST", "/auth/register", {
            email: uniqueEmail("guest"),
            password: "Correct-Horse-9",
            displayName: "Former guest",
        });
        assert.equal(registered.status, 201);
        assert.equal(guest.cookie("gid"), undefined);

        guest.token = registered.body.data.accessToken;
        const resumed = await guest.call("GET", `/sessions/${sessionId}`);
        assert.equal(resumed.status, 200);
        assert.equal(resumed.body.data.id, sessionId);
    });
});

describe("signing in after playing as a guest", () => {
    const password = "Correct-Horse-9";

    async function newAccount() {
        const email = uniqueEmail("claim");
        const player = new Player();
        const reply = await player.call("POST", "/auth/register", { email, password, displayName: uniqueName("Claimer") });
        player.token = reply.body.data.accessToken;
        return { email, player };
    }

    async function signIn(visitor: Player, email: string) {
        const reply = await visitor.call("POST", "/auth/login", { email, password });
        assert.equal(reply.status, 200);
        visitor.token = reply.body.data.accessToken;
    }

    async function playOnce(player: Player, slug: string): Promise<string> {
        const { id } = (await player.start(slug)).body.data;
        const [wrong] = await wrongWords(await answerOf(id));
        assert.equal((await player.guess(id, wrong!)).status, 200);
        return id;
    }

    it("moves the guest's games to the account", async () => {
        const { email } = await newAccount();
        const visitor = new Player();
        const daily = await playOnce(visitor, "lexiq-daily-5");
        const free = await playOnce(visitor, "lexiq-free-5");

        await signIn(visitor, email);

        assert.equal(visitor.cookie("gid"), undefined);
        for (const id of [daily, free]) assert.equal((await visitor.call("GET", `/sessions/${id}`)).status, 200);
        assert.equal((await visitor.start("lexiq-daily-5")).body.data.id, daily);
    });

    it("keeps the account's game when both played the day", async () => {
        const { email, player } = await newAccount();
        const own = await playOnce(player, "lexiq-daily-5");
        const visitor = new Player();
        const asGuest = await playOnce(visitor, "lexiq-daily-5");

        await signIn(visitor, email);

        assert.equal((await visitor.start("lexiq-daily-5")).body.data.id, own);
        assert.equal((await visitor.call("GET", `/sessions/${asGuest}`)).status, 404);
    });

    it("takes the guest's game over one the account only opened", async () => {
        const { email, player } = await newAccount();
        await player.start("lexiq-daily-5");
        const visitor = new Player();
        const asGuest = await playOnce(visitor, "lexiq-daily-5");

        await signIn(visitor, email);

        assert.equal((await visitor.start("lexiq-daily-5")).body.data.id, asGuest);
    });
});

describe("word administration", () => {
    type Scheduled = { dateKey: string; length: number; puzzleNumber: number; word: string };
    const admin = new Player();
    const member = new Player();

    before(async () => {
        for (const player of [admin, member]) {
            const reply = await player.call("POST", "/auth/register", {
                email: uniqueEmail("words"), password: "Correct-Horse-9", displayName: uniqueName("Words"),
            });
            player.token = reply.body.data.accessToken;
            if (player === admin) await db.query("UPDATE users SET role = 'ADMIN' WHERE id = $1", [reply.body.data.user.id]);
        }
    });

    const schedule = async () => (await admin.call("GET", "/admin/words?language=en")).body.data as Scheduled[];
    const sameDay = (list: Scheduled[], day: Scheduled) => list.find((d) => d.dateKey === day.dateKey && d.length === day.length)!;

    it("is for administrators only", async () => {
        assert.equal((await member.call("GET", "/admin/words?language=en")).status, 403);
        assert.equal((await new Player().call("GET", "/admin/words?language=en")).status, 401);
    });

    it("gives a coming day another word, never today", async () => {
        const [today, tomorrow] = await schedule();
        const replace = (day: Scheduled) => admin.call("POST", "/admin/words/replace", { language: "en", length: day.length, dateKey: day.dateKey });

        const reply = await replace(tomorrow!);
        assert.equal(reply.status, 200);
        const changed = sameDay(reply.body.data, tomorrow!);
        assert.notEqual(changed.word, tomorrow!.word);
        assert.equal(changed.puzzleNumber, tomorrow!.puzzleNumber);
        assert.equal(errorCode(await replace(today!)), "INVALID_DAY");
    });

    it("bans a word from the coming days, and the word import keeps it banned", async () => {
        const day = (await schedule())[2]!;

        const reply = await admin.call("POST", "/admin/words/ban", { language: "en", word: day.word });

        assert.equal(reply.status, 200);
        assert.ok((reply.body.data as Scheduled[]).every((d) => d.word !== day.word));
        assert.equal(spawnSync(process.execPath, ["--import", "tsx", "scripts/import-words.ts"]).status, 0);
        const { rows } = await db.query("SELECT is_playable FROM words WHERE game_type = 'lexiq' AND language = 'en' AND word = $1", [day.word]);
        assert.equal(rows[0].is_playable, false);
    });
});

describe("last administrator", () => {
    const sole = new Player();
    const other = new Player();
    let others: string[] = [];

    before(async () => {
        for (const player of [sole, other]) {
            const reply = await player.call("POST", "/auth/register", {
                email: uniqueEmail("sole"), password: "Correct-Horse-9", displayName: uniqueName("Sole"),
            });
            player.token = reply.body.data.accessToken;
            player.userId = reply.body.data.user.id;
        }
        // Admins made by the other tests step aside for the length of this one.
        others = (await db.query("UPDATE users SET role = 'USER' WHERE role = 'ADMIN' RETURNING id")).rows.map((r) => r.id);
        await db.query("UPDATE users SET role = 'ADMIN' WHERE id = $1", [sole.userId]);
    });

    after(async () => {
        await db.query("UPDATE users SET role = 'ADMIN' WHERE id = ANY($1)", [others]);
    });

    it("cannot be demoted or deleted, by anyone", async () => {
        assert.equal(errorCode(await sole.call("PATCH", `/users/${sole.userId}/role`, { role: "USER" })), "LAST_ADMIN");
        assert.equal(errorCode(await sole.call("PATCH", `/users/${sole.userId}`, { role: "USER" })), "LAST_ADMIN");
        assert.equal(errorCode(await sole.call("DELETE", `/users/${sole.userId}`)), "LAST_ADMIN");
        assert.equal(errorCode(await sole.call("DELETE", "/users/me", { currentPassword: "Correct-Horse-9" })), "LAST_ADMIN");
    });

    it("can step down once another administrator exists", async () => {
        await db.query("UPDATE users SET role = 'ADMIN' WHERE id = $1", [other.userId]);

        assert.equal((await sole.call("PATCH", `/users/${sole.userId}/role`, { role: "USER" })).status, 200);
    });
});

describe("status page", () => {
    // A stand-in for Uptime Kuma's public status page: two monitors, one of them down.
    const kuma = createServer((req, res) => {
        const body = req.url === "/api/status-page/wgames"
            ? { publicGroupList: [{ monitorList: [{ id: 1, name: "Site" }, { id: 2, name: "API" }] }] }
            : req.url === "/api/status-page/heartbeat/wgames"
                ? { heartbeatList: { "1": [{ status: 0, time: "2026-12-06 10:00:00.000" }, { status: 1, time: "2026-12-06 10:01:00.000" }], "2": [{ status: 0 }] }, uptimeList: { "1_24": 0.99876 } }
                : null;
        res.writeHead(body ? 200 : 404, { "Content-Type": "application/json" }).end(JSON.stringify(body ?? {}));
    });
    before(() => new Promise<void>((resolve) => { kuma.listen(8091, "127.0.0.1", resolve); }));
    after(() => { kuma.close(); });

    it("shows what the uptime monitor sees, newest check first", async () => {
        const reply = await new Player().call("GET", "/status");

        assert.equal(reply.status, 200);
        assert.deepEqual(reply.body.data.monitors, [
            { name: "Site", state: "up", uptime: 99.88, history: ["down", "up"], lastCheck: "2026-12-06T10:01:00.000Z" },
            { name: "API", state: "down", uptime: null, history: ["down"], lastCheck: null },
        ]);
    });
});

describe("display names", () => {
    const register = (displayName: string, player = new Player()) =>
        player.call("POST", "/auth/register", { email: uniqueEmail("name"), password: "Correct-Horse-9", displayName });

    it("are unique whatever the case and accents, on sign up and on rename", async () => {
        const taken = uniqueName("Éléonore");
        assert.equal((await register(taken)).status, 201);

        const copy = await register(taken.replace("Éléonore", "eleonore"));
        assert.equal(copy.status, 409);
        assert.equal(errorCode(copy), "DISPLAY_NAME_TAKEN");

        const other = new Player();
        other.token = (await register(uniqueName("Other"), other)).body.data.accessToken;
        assert.equal(errorCode(await other.call("PATCH", "/users/me", { displayName: taken.toUpperCase() })), "DISPLAY_NAME_TAKEN");
    });

    it("refuse insults", async () => {
        const reply = await register("connard 42");
        assert.equal(reply.status, 400);
        assert.equal(errorCode(reply), "DISPLAY_NAME_NOT_ALLOWED");
    });

    it("refuse names that are invisible, reversed or taken by the team", async () => {
        for (const name of ["​​​", "Zed‮abc", "Admin"]) {
            assert.equal(errorCode(await register(name)), "DISPLAY_NAME_NOT_ALLOWED", JSON.stringify(name));
        }
    });
});

describe("alveo", () => {
    const player = new Player();
    let session: { id: string; letters: string; goal: number; points: number; status: string; endedAt: string | null; words: { word: string }[] };
    let common: string[] = [];

    before(async () => {
        session = (await player.start("alveo-daily")).body.data;
        const { rows } = await db.query<{ word: string }>(
            "SELECT word FROM words WHERE game_type = \x27alveo\x27 AND language = \x27fr\x27 AND is_playable AND strpos(word, $1) > 0 AND word ~ $2 ORDER BY length(word) DESC, word",
            [session.letters[0], "^[" + session.letters + "]+$"],
        );
        common = rows.map((row) => row.word);
    });

    const find = async (word: string) => await player.guess(session.id, word);

    it("starts the grid of the day without any of its words", () => {
        assert.equal(session.letters.length, 7);
        assert.ok(session.goal > 0);
        assert.deepEqual(session.words, []);
        assert.ok(!JSON.stringify(session).includes(common[0]!));
        assert.ok(!("answers" in session));
    });

    it("refuses what is not a new word of the grid", async () => {
        const [center, other] = session.letters;
        assert.equal(errorCode(await find(center!.repeat(3))), "TOO_SHORT");
        assert.equal(errorCode(await find(other!.repeat(4))), "MISSING_CENTER");
        assert.equal(errorCode(await find(center + "SSS")), "WRONG_LETTERS");
        assert.equal(errorCode(await find(center!.repeat(19))), "UNKNOWN_WORD");

        assert.equal((await find(common.at(-1)!)).status, 200);
        assert.equal(errorCode(await find(common.at(-1)!)), "ALREADY_GUESSED");
    });

    it("wins the day at the goal and still takes words after it", async () => {
        let won = session;
        let next = 0;
        while (won.status !== "won") won = (await find(common[next++]!)).body.data;
        assert.ok(won.points >= won.goal);
        assert.ok(won.endedAt);

        const more = await find(common[next]!);
        assert.equal(more.status, 200);
        assert.equal(more.body.data.status, "won");
        assert.equal(more.body.data.endedAt, won.endedAt);
        assert.ok(more.body.data.points > won.points);
        assert.equal((await player.start("alveo-daily")).body.data.words.length, more.body.data.words.length);
    });

    it("stays out of the word games\x27 home, history and ranking", async () => {
        const today = await player.call("GET", "/games/today?language=fr");
        assert.ok(today.body.data.games.every((game: { slug: string }) => game.slug.startsWith("lexiq")));
        assert.equal(today.body.data.alveo.status, "won");
        assert.ok(today.body.data.alveo.words > 0 && today.body.data.alveo.points >= today.body.data.alveo.goal);
        assert.equal(errorCode(await player.call("GET", "/games/alveo-daily/leaderboard?language=fr")), "NOT_A_DAILY_GAME");
    });

    it("counts the reached day in its own streak and in the history once signed up", async () => {
        const stats = (await player.call("GET", "/games/alveo-daily/stats?language=fr")).body.data;
        assert.equal(stats.won, 1);
        assert.equal(stats.currentStreak, 1);

        const registered = await player.call("POST", "/auth/register", {
            email: uniqueEmail("alveo"), password: "Correct-Horse-9", displayName: uniqueName("Alveo"),
        });
        player.token = registered.body.data.accessToken;
        const history = (await player.call("GET", "/users/me/games")).body.data;
        const entry = history.find((game: { slug: string }) => game.slug === "alveo-daily");
        assert.ok(entry.words > 0 && entry.score > 0);
        assert.equal(entry.answer, null);
        assert.deepEqual(entry.marks, []);
    });

    it("shows the words of yesterday's grid, which takes no more", async () => {
        const yesterday = new Date(Date.parse(parisToday() + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);
        await db.query(
            "INSERT INTO daily_hives (date_key, language, letters, number) VALUES ($1, 'fr', $2, 0) ON CONFLICT DO NOTHING",
            [yesterday, session.letters],
        );
        const reply = await player.call("POST", "/games/alveo-daily/sessions", { language: "fr", date: yesterday });
        assert.equal(reply.status, 200);
        assert.equal(reply.body.data.dateKey, yesterday);
        assert.ok(reply.body.data.answers.length >= 20);
        assert.equal(errorCode(await player.guess(reply.body.data.id, reply.body.data.answers[0])), "SESSION_FINISHED");
    });
});

const parisToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

describe("tandem", () => {
    const player = new Player();

    it("gives everyone the same grid whatever the language, without its solution", async () => {
        const mine = (await player.start("tandem-daily", "en")).body.data;
        assert.equal(mine.givens.length, 36);
        assert.equal(mine.solution, null);
        assert.equal((await player.start("tandem-daily", "fr")).body.data.id, mine.id);
        assert.equal((await new Player().start("tandem-daily", "fr")).body.data.givens, mine.givens);
    });

    it("is won with the solved grid only, and the time is the score", async () => {
        const { id, givens } = (await player.start("tandem-daily")).body.data;
        assert.equal(errorCode(await player.guess(id, givens.replaceAll(".", "0"))), "WRONG_GRID");

        const { rows } = await db.query<{ solution: string }>("SELECT state->>\x27solution\x27 AS solution FROM game_sessions WHERE id = $1", [id]);
        // A claimed time longer than the game has been open is cut down to it.
        const reply = await player.call("POST", `/sessions/${id}/guesses`, { guess: rows[0]!.solution, seconds: 99999 });
        assert.equal(reply.body.data.status, "won");
        assert.ok(reply.body.data.score < 600);
        assert.equal(reply.body.data.solution, rows[0]!.solution);
        assert.ok(reply.body.data.score >= 1);
        assert.equal(errorCode(await player.guess(id, rows[0]!.solution)), "SESSION_FINISHED");

        const stats = (await player.call("GET", "/games/tandem-daily/stats?language=en")).body.data;
        assert.equal(stats.currentStreak, 1);
        const today = (await player.call("GET", "/games/today?language=en")).body.data;
        assert.equal(today.tandem.status, "won");
        assert.equal(today.tandem.seconds, reply.body.data.score);
        assert.equal(errorCode(await player.call("GET", "/games/tandem-daily/leaderboard?language=fr")), "NOT_A_DAILY_GAME");

        const registered = await player.call("POST", "/auth/register", {
            email: uniqueEmail("tandem"), password: "Correct-Horse-9", displayName: uniqueName("Tandem"),
        });
        player.token = registered.body.data.accessToken;
        const history = (await player.call("GET", "/users/me/games")).body.data;
        const entry = history.find((game: { slug: string }) => game.slug === "tandem-daily");
        assert.equal(entry.score, reply.body.data.score);
        assert.equal(entry.answer, null);
        assert.equal(entry.words, null);
    });
});

describe("daily game", () => {
    const player = new Player();
    let sessionId = "";
    let answer = "";
    let wrong = "";

    it("starts with a guest cookie, a grid number and a hidden answer", async () => {
        const reply = await player.start("lexiq-daily-5");
        assert.equal(reply.status, 200);
        assert.ok(player.cookie("gid"));
        const session = reply.body.data;
        assert.equal(session.status, "playing");
        assert.equal(session.answer, null);
        assert.ok(Number.isInteger(session.puzzleNumber));
        sessionId = session.id;
        answer = await answerOf(sessionId);
        [wrong] = (await wrongWords(answer)) as [string];
    });

    it("resumes the same session", async () => {
        assert.equal((await player.start("lexiq-daily-5")).body.data.id, sessionId);
        assert.equal((await player.call("GET", `/sessions/${sessionId}`)).body.data.id, sessionId);
    });

    it("refuses malformed guesses with a reason", async () => {
        const short = await player.guess(sessionId, "ab");
        assert.equal(short.status, 400);
        assert.equal(errorCode(short), "WRONG_LENGTH");
        assert.equal(short.body.errors[0].details.expected, 5);

        assert.equal(errorCode(await player.guess(sessionId, "12345")), "INVALID_GUESS");
        assert.equal(errorCode(await player.guess(sessionId, "zzzzz")), "UNKNOWN_WORD");
    });

    it("scores a valid guess whatever the case, and keeps the answer hidden", async () => {
        const reply = await player.guess(sessionId, wrong.toLowerCase());
        assert.equal(reply.status, 200);
        assert.equal(reply.body.data.attempts, 1);
        assert.equal(reply.body.data.guesses[0].result.length, 5);
        assert.equal(reply.body.data.answer, null);

        assert.equal(errorCode(await player.guess(sessionId, wrong)), "ALREADY_GUESSED");
    });

    it("wins with the answer and reveals it", async () => {
        const reply = await player.guess(sessionId, answer);
        assert.equal(reply.body.data.status, "won");
        assert.equal(reply.body.data.score, 2);
        assert.equal(reply.body.data.answer, answer);
        assert.equal(typeof reply.body.data.definition, "string");
        assert.equal(reply.body.data.remaining.length, 2);
        assert.equal(reply.body.data.remaining[1], 1);
    });

    it("cannot be played again the same day", async () => {
        assert.equal(errorCode(await player.guess(sessionId, wrong)), "SESSION_FINISHED");
        const again = await player.start("lexiq-daily-5");
        assert.equal(again.body.data.id, sessionId);
        assert.equal(again.body.data.status, "won");
    });

    it("is hidden from other players", async () => {
        const other = new Player();
        await other.start("lexiq-free-5");
        const reply = await other.call("GET", `/sessions/${sessionId}`);
        assert.equal(reply.status, 403);
        assert.equal(errorCode(reply), "SESSION_ACCESS_DENIED");
    });

    it("counts the win in the player's stats, for this language only", async () => {
        const stats = (await player.call("GET", "/games/lexiq-daily-5/stats?language=fr")).body.data;
        assert.deepEqual(stats, {
            played: 1, won: 1, currentStreak: 1, bestStreak: 1, freezes: 0, frozenDays: [], bestScore: 2, distribution: [0, 1, 0, 0, 0, 0],
        });

        const english = (await player.call("GET", "/games/lexiq-daily-5/stats?language=en")).body.data;
        assert.equal(english.played, 0);
    });

    it("gives empty stats to someone who never played, and requires a language", async () => {
        const stranger = new Player();
        const reply = await stranger.call("GET", "/games/lexiq-daily-5/stats?language=fr");
        assert.equal(reply.status, 200);
        assert.equal(reply.body.data.played, 0);
        assert.equal(stranger.cookie("gid"), undefined);

        assert.equal(errorCode(await stranger.call("GET", "/games/lexiq-daily-5/stats")), "UNSUPPORTED_LANGUAGE");
    });

    it("keeps a winning guest out of the ranking", async () => {
        const reply = await player.call("GET", "/games/lexiq-daily-5/leaderboard?language=fr");
        assert.equal(reply.status, 200);
        assert.equal(reply.body.data.me, null);
    });
});

describe("leaderboard", () => {
    it("ranks an account that won today's word, under its display name", async () => {
        const player = new Player();
        const register = await player.call("POST", "/auth/register", {
            email: uniqueEmail("rank"),
            password: "Correct-Horse-9",
            displayName: "Ranked E2E",
        });
        player.token = register.body.data.accessToken;

        const sessionId = (await player.start("lexiq-daily-5")).body.data.id;
        await player.guess(sessionId, await answerOf(sessionId));

        const board = (await player.call("GET", "/games/lexiq-daily-5/leaderboard?language=fr")).body.data;
        assert.equal(board.me.displayName, "Ranked E2E");
        assert.equal(board.me.score, 1);
        assert.equal(board.me.isMe, true);
        assert.ok(board.me.rank >= 1 && board.me.rank <= board.players);
        assert.ok(board.top.length <= 10);
        // Public: only what the player chose to show.
        for (const entry of [...board.top, board.me]) {
            assert.deepEqual(Object.keys(entry).sort(), ["displayName", "durationSeconds", "isMe", "rank", "score"]);
        }
    });

    it("ranks the week by words found and the current streaks", async () => {
        const player = new Player();
        const register = await player.call("POST", "/auth/register", {
            email: uniqueEmail("week"),
            password: "Correct-Horse-9",
            displayName: "Week E2E",
        });
        player.token = register.body.data.accessToken;
        const sessionId = (await player.start("lexiq-daily-5", "en")).body.data.id;
        await player.guess(sessionId, await answerOf(sessionId));

        for (const period of ["week", "streak"]) {
            const board = (await player.call("GET", `/games/lexiq-daily-5/leaderboard?language=en&period=${period}`)).body.data;
            assert.equal(board.period, period);
            assert.equal(board.me.displayName, "Week E2E");
            assert.equal(board.me.score, 1, period);
        }

        const reply = await player.call("GET", "/games/lexiq-daily-5/leaderboard?language=en&period=year");
        assert.equal(errorCode(reply), "INVALID_PERIOD");
    });

    it("only exists for daily games", async () => {
        const reply = await new Player().call("GET", "/games/lexiq-free-5/leaderboard?language=fr");
        assert.equal(reply.status, 400);
        assert.equal(errorCode(reply), "NOT_A_DAILY_GAME");
    });
});

describe("free and hard games", () => {
    const player = new Player();

    it("resumes the unfinished game, gives up, then deals a new word", async () => {
        const first = (await player.start("lexiq-free-5")).body.data;
        assert.equal(first.dateKey, null);
        assert.equal(first.puzzleNumber, null);
        assert.equal((await player.start("lexiq-free-5")).body.data.id, first.id);

        const abandoned = await player.call("POST", `/sessions/${first.id}/abandon`);
        assert.equal(abandoned.body.data.status, "abandoned");
        assert.equal(typeof abandoned.body.data.answer, "string");
        assert.equal(errorCode(await player.call("POST", `/sessions/${first.id}/abandon`)), "SESSION_FINISHED");

        assert.notEqual((await player.start("lexiq-free-5")).body.data.id, first.id);
    });

    it("loses after the last attempt and reveals the answer", async () => {
        const session = (await player.start("lexiq-free-5")).body.data;
        const answer = await answerOf(session.id);
        let reply: Reply | undefined;
        for (const word of await wrongWords(answer, "fr", session.maxAttempts)) reply = await player.guess(session.id, word);

        assert.equal(reply!.body.data.status, "lost");
        assert.equal(reply!.body.data.score, null);
        assert.equal(reply!.body.data.answer, answer);
    });

    it("hard mode keeps found letters in place", async () => {
        const session = (await player.start("lexiq-hardcore-5")).body.data;
        const answer = await answerOf(session.id);
        const first = answer[0]!;
        const [sameStart] = await wrongWords(answer, "fr", 1, `AND word LIKE '${first}%'`);
        const [otherStart] = await wrongWords(answer, "fr", 1, `AND word NOT LIKE '${first}%'`);

        await player.guess(session.id, sameStart!);
        const reply = await player.guess(session.id, otherStart!);
        assert.equal(errorCode(reply), "HARD_MODE_VIOLATION");
        assert.equal(reply.body.errors[0].details.letter, first);
        assert.equal(reply.body.errors[0].details.position, 0);
    });
});

describe("history", () => {
    it("lists an account's finished games, newest first, with the answers", async () => {
        const player = new Player();
        const register = await player.call("POST", "/auth/register", {
            email: uniqueEmail("history"),
            password: "Correct-Horse-9",
            displayName: "History E2E",
        });
        player.token = register.body.data.accessToken;

        const free = (await player.start("lexiq-free-5")).body.data;
        await player.call("POST", `/sessions/${free.id}/abandon`);
        const daily = (await player.start("lexiq-daily-5")).body.data;
        const answer = await answerOf(daily.id);
        await player.guess(daily.id, answer);
        await player.start("lexiq-free-7");

        const history = (await player.call("GET", "/users/me/games")).body.data;
        assert.deepEqual(history.map((entry: any) => [entry.slug, entry.status, entry.score]), [
            ["lexiq-daily-5", "won", 1],
            ["lexiq-free-5", "abandoned", null],
        ]);
        assert.equal(history[0].answer, answer);
        assert.deepEqual(history[0].marks, [Array(5).fill("correct")]);
        assert.equal(history[0].puzzleNumber, daily.puzzleNumber);
        assert.equal(history[1].puzzleNumber, null);

        assert.equal((await player.call("GET", "/users/me/games?limit=1")).body.data.length, 1);
    });

    it("is open to a guest for their own games, not to a visitor without any", async () => {
        const guest = new Player();
        await guest.start("lexiq-free-5");
        assert.deepEqual((await guest.call("GET", "/users/me/games")).body.data, []);
        assert.equal((await guest.call("GET", "/users/me/calendar?language=fr")).status, 200);
        assert.equal((await new Player().call("GET", "/users/me/games")).status, 401);
    });

    it("puts the words of the day in the month's calendar", async () => {
        const player = new Player();
        const register = await player.call("POST", "/auth/register", {
            email: uniqueEmail("calendar"),
            password: "Correct-Horse-9",
            displayName: "Calendar E2E",
        });
        player.token = register.body.data.accessToken;
        const daily = (await player.start("lexiq-daily-5")).body.data;
        await player.guess(daily.id, await answerOf(daily.id));
        await player.start("lexiq-free-5");

        const days = (await player.call("GET", "/users/me/calendar?language=fr")).body.data;
        assert.deepEqual(days.map((day: any) => [day.dateKey, day.slug, day.status, day.score]), [
            [daily.dateKey, "lexiq-daily-5", "won", 1],
        ]);
        assert.deepEqual((await player.call("GET", "/users/me/calendar?language=en")).body.data, []);
        assert.equal(errorCode(await player.call("GET", "/users/me/calendar?language=fr&month=2026-13")), "INVALID_MONTH");
    });
});

describe("today", () => {
    it("tells where the player stands on each daily game, without starting one", async () => {
        const player = new Player();
        const before = (await player.call("GET", "/games/today?language=fr")).body.data;
        const five = before.games.find((game: any) => game.slug === "lexiq-daily-5");
        assert.equal(five.status, null);
        assert.equal(five.attempts, 0);
        assert.equal(typeof five.puzzleNumber, "number");
        assert.equal(player.cookie("gid"), undefined, "no guest made by a read");

        const session = (await player.start("lexiq-daily-5")).body.data;
        const answer = await answerOf(session.id);
        const [wrong] = await wrongWords(answer);
        await player.guess(session.id, wrong!);
        await player.guess(session.id, answer);

        const after = (await player.call("GET", "/games/today?language=fr")).body.data;
        const won = after.games.find((game: any) => game.slug === "lexiq-daily-5");
        assert.equal(won.status, "won");
        assert.equal(won.score, 2);
        assert.equal(won.attempts, 2);
        assert.deepEqual(won.marks[1], ["correct", "correct", "correct", "correct", "correct"]);
        assert.ok(won.marks.flat().every((mark: string) => ["correct", "present", "absent"].includes(mark)));
    });
});

describe("archive", () => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

    it("plays a past word of the day again, without touching the daily stats", async () => {
        const player = new Player();
        const { rows } = await db.query<{ day: string }>(
            "SELECT to_char(MAX(date_key), 'YYYY-MM-DD') AS day FROM daily_words WHERE language = 'fr' AND length = 5 AND date_key < $1::date",
            [today],
        );
        const day = rows[0]!.day;
        assert.ok(day, "no past word scheduled: run words:schedule with days back");

        const before = (await player.call("GET", "/games/lexiq-archive-5/archive?language=fr")).body.data;
        const entry = before.find((item: any) => item.dateKey === day);
        assert.equal(entry.status, null);
        assert.ok(before.every((item: any) => item.dateKey < today));

        const session = (await player.call("POST", "/games/lexiq-archive-5/sessions", { language: "fr", date: day })).body.data;
        assert.equal(session.mode, "archive");
        assert.equal(session.puzzleNumber, entry.puzzleNumber);
        await player.guess(session.id, await answerOf(session.id));

        const after = (await player.call("GET", "/games/lexiq-archive-5/archive?language=fr")).body.data;
        assert.equal(after.find((item: any) => item.dateKey === day).status, "won");
        assert.equal((await player.call("GET", "/games/lexiq-daily-5/stats?language=fr")).body.data.played, 0);
    });

    it("refuses today, a missing or a malformed day", async () => {
        const player = new Player();
        for (const date of [today, undefined, "yesterday"]) {
            const reply = await player.call("POST", "/games/lexiq-archive-5/sessions", { language: "fr", date });
            assert.equal(errorCode(reply), "INVALID_DATE", String(date));
        }
        assert.equal(errorCode(await player.call("GET", "/games/lexiq-free-5/archive?language=fr")), "NOT_AN_ARCHIVE_GAME");
    });
});

describe("catching up yesterday", () => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
    const daysAgo = (days: number) => new Date(Date.parse(`${today}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

    it("plays yesterday's word in the daily game, for the streak", async () => {
        const player = new Player();
        const session = (await player.call("POST", "/games/lexiq-daily-5/sessions", { language: "fr", date: daysAgo(1) })).body.data;
        assert.equal(session.mode, "daily");
        assert.equal(session.dateKey, daysAgo(1));
        await player.guess(session.id, await answerOf(session.id));

        const stats = (await player.call("GET", "/games/lexiq-daily-5/stats?language=fr")).body.data;
        assert.equal(stats.currentStreak, 1);
        const archive = (await player.call("GET", "/games/lexiq-archive-5/archive?language=fr")).body.data;
        assert.equal(archive.find((item: any) => item.dateKey === daysAgo(1)).status, "won");
        const entry = archive.find((item: any) => item.dateKey === daysAgo(1));
        assert.equal(entry.score, 1);
        assert.equal(entry.answer, await answerOf(session.id));
        assert.equal(entry.marks.length, 1);
        assert.equal(archive.find((item: any) => item.status === null)?.answer ?? null, null);

        // Opened from the archive, the day shows the game played, not a new one.
        const review = (await player.call("POST", "/games/lexiq-archive-5/sessions", { language: "fr", date: daysAgo(1) })).body.data;
        assert.equal(review.id, session.id);
        assert.equal(review.status, "won");
    });

    it("refuses an older day, and a day already replayed in the archive", async () => {
        const player = new Player();
        const older = await player.call("POST", "/games/lexiq-daily-5/sessions", { language: "fr", date: daysAgo(2) });
        assert.equal(errorCode(older), "INVALID_DATE");

        await player.call("POST", "/games/lexiq-archive-5/sessions", { language: "fr", date: daysAgo(1) });
        const replayed = await player.call("POST", "/games/lexiq-daily-5/sessions", { language: "fr", date: daysAgo(1) });
        assert.equal(errorCode(replayed), "DAY_ALREADY_PLAYED");
    });
});

describe("languages", () => {
    const player = new Player();

    it("requires a supported language", async () => {
        assert.equal(errorCode(await player.call("POST", "/games/lexiq-free-5/sessions", {})), "UNSUPPORTED_LANGUAGE");
        assert.equal(errorCode(await player.start("lexiq-free-5", "de")), "UNSUPPORTED_LANGUAGE");
    });

    it("plays the English word of the day as its own game, with English words only", async () => {
        const french = (await player.start("lexiq-daily-5", "fr")).body.data;
        const english = (await player.start("lexiq-daily-5", "en")).body.data;
        assert.notEqual(english.id, french.id);
        assert.equal(english.language, "en");

        const answer = await answerOf(english.id);
        const { rows } = await db.query<{ word: string }>(
            "SELECT word FROM words WHERE language = 'fr' AND length = 5 EXCEPT SELECT word FROM words WHERE language = 'en' LIMIT 1",
        );
        assert.equal(errorCode(await player.guess(english.id, rows[0]!.word)), "UNKNOWN_WORD");
        assert.equal((await player.guess(english.id, answer)).body.data.status, "won");

        assert.equal((await player.start("lexiq-daily-5", "fr")).body.data.id, french.id);
    });
});

describe("bad input", () => {
    const player = new Player();

    it("never answers 500 to a request with no body", async () => {
        const admin = new Player();
        const reply = await admin.call("POST", "/auth/register", {
            email: uniqueEmail("nobody"), password: "Correct-Horse-9", displayName: uniqueName("Nobody"),
        });
        admin.token = reply.body.data.accessToken;
        await db.query("UPDATE users SET role = 'ADMIN' WHERE id = $1", [reply.body.data.user.id]);

        const session = (await player.start("lexiq-free-5")).body.data.id;
        const calls: [Player, string, string][] = [
            [admin, "PATCH", `/users/${reply.body.data.user.id}/role`],
            [admin, "POST", "/users"],
            [admin, "PATCH", `/users/${reply.body.data.user.id}`],
            [admin, "POST", "/admin/words/ban"],
            [admin, "POST", "/admin/words/replace"],
            [admin, "PATCH", "/users/me"],
            [admin, "PATCH", "/users/me/password"],
            [admin, "DELETE", "/users/me"],
            [player, "POST", `/sessions/${session}/guesses`],
            [new Player(), "POST", "/auth/login"],
            [new Player(), "POST", "/auth/register"],
            [new Player(), "POST", "/auth/password/forgot"],
            [new Player(), "POST", "/auth/password/reset"],
            [new Player(), "POST", "/auth/email/verify"],
        ];
        for (const [who, method, path] of calls) {
            const status = (await who.call(method, path)).status;
            assert.ok(status < 500, `${method} ${path} answered ${status}`);
        }
    });

    it("keeps API answers out of caches", async () => {
        assert.equal((await fetch(API + "/games")).headers.get("cache-control"), "no-store");
        assert.equal((await fetch(API + "/users/me")).headers.get("cache-control"), "no-store");
    });

    it("answers 404, not 500, to a malformed id or an unknown game", async () => {
        await player.start("lexiq-free-5");
        assert.equal((await player.call("GET", "/sessions/not-a-uuid")).status, 404);
        assert.equal((await player.start("nope")).status, 404);
    });
});

// Last: it uses up the guess budget of this IP for a minute.
describe("shared results", () => {
    const SITE = API.replace(/\/api\/v1$/, "");
    const grid = [[0, 0, 1, 0, 2], [0, 2, 2, 0, 2], [2, 2, 2, 2, 2]];
    const link = (slug: string, language: "fr" | "en", rows = grid, number: number | null = 42) =>
        SITE + "/s/" + slug + "/" + encodeShareCode({ number, language, grid: rows });

    it("serve a link preview with the score and an image of the marks, then send people to the game", async () => {
        const response = await fetch(link("lexiq-daily-5", "fr"));
        assert.equal(response.status, 200);
        const html = await response.text();

        assert.match(html, /<meta property="og:title" content="Lexiq #42 \(FR\) 3\/6">/);
        assert.match(html, /<meta property="og:image" content="http:\/\/[^"]+\/api\/v1\/share\/image\.png\?g=00102\.02202\.22222">/);
        assert.match(html, /http-equiv="refresh" content="0;url=[^"]+\/play\/lexiq-daily-5\?lang=fr"/);

        const image = await fetch(API + "/share/image.png?g=00102.02202.22222");
        assert.equal(image.headers.get("content-type"), "image/png");
        assert.notEqual(image.headers.get("cache-control"), "no-store");
        assert.equal((await image.arrayBuffer()).byteLength > 1000, true);
    });

    it("score a grid that does not end on the word as lost", async () => {
        const html = await (await fetch(link("lexiq-free-5", "en", grid.slice(0, 2), null))).text();
        assert.match(html, /content="Lexiq \(EN\) X\/6"/);
    });

    it("refuse anything that is not a grid of the game", async () => {
        for (const code of ["%3Cscript%3E", "42-xx-0606", "42-fr", "42-fr-zz"]) {
            assert.equal((await fetch(SITE + "/s/lexiq-daily-5/" + code)).status, 404, code);
        }
        assert.equal((await fetch(API + "/share/image.png?g=abc")).status, 404);
        assert.equal((await fetch(link("no-such-game", "fr"))).status, 404);
    });
});

describe("rate limit", () => {
    it("stops password guessing on login after a few attempts a minute", async () => {
        // Fresh browsers, one IP: the limit follows the address, not the cookies.
        const ip = randomIp();
        const attempts = [];
        for (let i = 0; i < 12; i++) {
            attempts.push((await new Player(ip).call("POST", "/auth/login", { email: uniqueEmail("guess"), password: "Wrong-Horse-9" })).status);
        }
        assert.ok(attempts.includes(429), String(attempts));
    });

    it("stops guesses from one IP before 60 a minute", async () => {
        const player = new Player();
        const session = (await player.start("lexiq-free-7")).body.data;
        const statuses: number[] = [];
        for (let i = 0; i < 60 && !statuses.includes(429); i++) {
            statuses.push((await player.guess(session.id, "zzzzzzz")).status);
        }
        assert.ok(statuses.includes(429), `no 429 in ${statuses.length} guesses`);
    });
});

describe("ads", () => {
    it("are off for the whole site unless ADS_ENABLED says otherwise", async () => {
        const reply = await new Player().call("GET", "/ads");
        assert.equal(reply.status, 200);
        assert.deepEqual(reply.body.data, { enabled: false });
    });

    it("can be turned off on an account", async () => {
        const player = new Player();
        const register = await player.call("POST", "/auth/register", {
            email: uniqueEmail("ads"),
            password: "Correct-Horse-9",
            displayName: "Ads E2E",
        });
        player.token = register.body.data.accessToken;
        assert.equal(register.body.data.user.adsOff, false);

        const off = await player.call("PATCH", "/users/me", { adsOff: true });
        assert.equal(off.body.data.adsOff, true);
        assert.equal((await player.call("GET", "/users/me")).body.data.adsOff, true);
        assert.equal(errorCode(await player.call("PATCH", "/users/me", { adsOff: "yes" })), "INVALID_FIELD");
    });
});

describe("sign-in lock", () => {
    it("locks an account after 10 failures, from any address, even with the right password", async () => {
        const email = uniqueEmail("lock");
        const password = "Correct-Horse-9";
        await new Player().call("POST", "/auth/register", { email, password, displayName: "Lock E2E" });

        // A new player each time: a new address, so only the per-account lock can stop them.
        for (let i = 0; i < 10; i++) {
            const reply = await new Player().call("POST", "/auth/login", { email, password: "Wrong-Horse-9" });
            assert.equal(errorCode(reply), "INVALID_CREDENTIALS");
        }
        const locked = await new Player().call("POST", "/auth/login", { email, password });
        assert.equal(locked.status, 429);
        assert.equal(errorCode(locked), "ACCOUNT_LOCKED");
    });
});

describe("current password lock", () => {
    it("stops guessing the password through a stolen token, and leaves signing in alone", async () => {
        const email = uniqueEmail("guess");
        const password = "Correct-Horse-9";
        const player = new Player();
        const register = await player.call("POST", "/auth/register", { email, password, displayName: "Guess E2E" });
        player.token = register.body.data.accessToken;

        for (let i = 0; i < 10; i++) {
            const reply = await player.call("PATCH", "/users/me/password", { currentPassword: "Wrong-Horse-9", newPassword: "New-Horse-Battery-7" });
            assert.equal(errorCode(reply), "PASSWORD_INVALID");
        }
        // Locked, even with the right password.
        const locked = await player.call("PATCH", "/users/me/password", { currentPassword: password, newPassword: "New-Horse-Battery-7" });
        assert.equal(locked.status, 429);
        assert.equal(errorCode(locked), "ACCOUNT_LOCKED");
        assert.equal(errorCode(await player.call("DELETE", "/users/me", { currentPassword: password })), "ACCOUNT_LOCKED");

        // The owner can still sign in with the password.
        assert.equal((await new Player().call("POST", "/auth/login", { email, password })).status, 200);
    });
});

describe("data export", () => {
    it("gives the account and every game, without the answer of a game still being played", async () => {
        const player = new Player();
        const email = uniqueEmail("export");
        const register = await player.call("POST", "/auth/register", { email, password: "Correct-Horse-9", displayName: "Export E2E" });
        player.token = register.body.data.accessToken;

        const daily = (await player.start("lexiq-daily-5")).body.data;
        await player.guess(daily.id, await answerOf(daily.id));
        await player.start("lexiq-free-5");

        const reply = await player.call("GET", "/users/me/export");
        assert.equal(reply.status, 200);
        const data = reply.body.data;
        assert.equal(data.account.email, email);
        assert.ok(data.account.lastSeenAt);
        assert.equal(data.games.length, 2);
        const [won, playing] = data.games;
        assert.equal(won.game, "lexiq-daily-5");
        assert.equal(won.status, "won");
        assert.equal(won.answer, await answerOf(daily.id));
        assert.equal(won.guesses.length, 1);
        assert.equal(playing.status, "playing");
        assert.equal(playing.answer, null);

        assert.equal((await new Player().call("GET", "/users/me/export")).status, 401);
    });
});

/** The last link mailed to this address: without SMTP the API prints its mails, and scripts/e2e.ts keeps them in e2e-api.log. */
async function mailedToken(email: string, page: "reset-password" | "verify-email"): Promise<string> {
    const link = new RegExp(`/${page}#token=([\\w-]+)`);
    for (let i = 0; i < 30; i++) {
        const log = readFileSync("e2e-api.log", "utf8");
        const start = log.lastIndexOf(`To ${email}:`);
        const token = start >= 0 ? link.exec(log.slice(start))?.[1] : undefined;
        if (token) return token;
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`no ${page} mail for ${email}`);
}

describe("skins", () => {
    it("are earned with the streak: locked ones are refused until then", async () => {
        const player = new Player();
        const register = await player.call("POST", "/auth/register", { email: uniqueEmail("skin"), password: "Correct-Horse-9", displayName: "Skin E2E" });
        player.token = register.body.data.accessToken;
        assert.equal(register.body.data.user.skin, "highlighter");

        assert.equal(errorCode(await player.call("PATCH", "/users/me", { skin: "stamp" })), "SKIN_LOCKED");
        assert.equal(errorCode(await player.call("PATCH", "/users/me", { skin: "rainbow" })), "INVALID_FIELD");

        // Seven won days in a row, the last one yesterday, earn the 7-day skin.
        await db.query(
            `INSERT INTO game_sessions (game_id, user_id, status, date_key, language, score, ended_at)
             SELECT g.id, $1, 'won', to_char(CURRENT_DATE - d, 'YYYY-MM-DD'), 'fr', 3, NOW()
             FROM games g, generate_series(1, 7) d WHERE g.slug = 'lexiq-daily-5'`,
            [register.body.data.user.id],
        );
        const stamp = await player.call("PATCH", "/users/me", { skin: "stamp" });
        assert.equal(stamp.body.data.skin, "stamp");
        assert.equal(errorCode(await player.call("PATCH", "/users/me", { skin: "forest" })), "SKIN_LOCKED");
    });
});

describe("guest creation", () => {
    it("is limited per address, and a returning player is not counted", async () => {
        const ip = randomIp();
        const statuses: number[] = [];
        for (let i = 0; i < 22; i++) {
            statuses.push((await new Player(ip).call("POST", "/games/lexiq-free-5/sessions", { language: "fr" })).status);
        }
        assert.equal(statuses.filter((status) => status !== 429).length, 20);
        assert.equal(statuses.at(-1), 429);

        // With its cookie, the same address still plays.
        const returning = new Player(randomIp());
        await returning.call("POST", "/games/lexiq-free-5/sessions", { language: "fr" });
        for (let i = 0; i < 25; i++) {
            assert.notEqual((await returning.call("POST", "/games/lexiq-free-7/sessions", { language: "fr" })).status, 429);
        }
    });
});

describe("request size", () => {
    it("refuses a body that is too large with 413, not a server error", async () => {
        const reply = await new Player().call("POST", "/auth/login", { email: "a@b.c", password: "x".repeat(40_000) });
        assert.equal(reply.status, 413);
        assert.equal(errorCode(reply), "PAYLOAD_TOO_LARGE");
    });
});

describe("forgotten password", () => {
    it("mails a link that sets a new password once, and says the same for unknown emails", async () => {
        const email = uniqueEmail("forgot");
        await new Player().call("POST", "/auth/register", { email, password: "Correct-Horse-9", displayName: "Forgot E2E" });

        const known = await new Player().call("POST", "/auth/password/forgot", { email, language: "fr" });
        const unknown = await new Player().call("POST", "/auth/password/forgot", { email: uniqueEmail("nobody") });
        assert.equal(known.status, 200);
        assert.deepEqual(unknown.body.data, known.body.data);

        const token = await mailedToken(email, "reset-password");

        // A second request within a minute answers the same, and mails nothing more.
        const mails = () => readFileSync("e2e-api.log", "utf8").split(`To ${email}:`).length - 1;
        const before = mails();
        const again = await new Player().call("POST", "/auth/password/forgot", { email, language: "fr" });
        assert.equal(again.status, 200);
        await new Promise((resolve) => setTimeout(resolve, 500));
        assert.equal(mails(), before);

        const weak = await new Player().call("POST", "/auth/password/reset", { token, password: "short" });
        assert.equal(errorCode(weak), "PASSWORD_POLICY_LENGTH");

        // The refused password did not use up the link.
        assert.equal((await new Player().call("POST", "/auth/password/reset", { token, password: "New-Horse-Battery-7" })).status, 200);
        assert.equal(errorCode(await new Player().call("POST", "/auth/password/reset", { token, password: "Other-Horse-Battery-7" })), "INVALID_LINK");

        assert.equal(errorCode(await new Player().call("POST", "/auth/login", { email, password: "Correct-Horse-9" })), "INVALID_CREDENTIALS");
        const login = await new Player().call("POST", "/auth/login", { email, password: "New-Horse-Battery-7" });
        assert.equal(login.status, 200);
        // Opening the mailed link proved the address too.
        assert.equal(login.body.data.user.emailVerified, true);
    });
});

describe("email verification", () => {
    it("confirms the address once, and asks again when it changes", async () => {
        const player = new Player();
        const email = uniqueEmail("verify");
        const register = await player.call("POST", "/auth/register", { email, password: "Correct-Horse-9", displayName: "Verify E2E", language: "fr" });
        player.token = register.body.data.accessToken;
        assert.equal(register.body.data.user.emailVerified, false);

        const token = await mailedToken(email, "verify-email");
        assert.ok(readFileSync("e2e-api.log", "utf8").includes("Confirme ton adresse WGames"));
        assert.equal((await new Player().call("POST", "/auth/email/verify", { token })).status, 200);
        assert.equal((await player.call("GET", "/users/me")).body.data.emailVerified, true);
        assert.equal(errorCode(await new Player().call("POST", "/auth/email/verify", { token })), "INVALID_LINK");

        const changed = await player.call("PATCH", "/users/me", { email: uniqueEmail("verify-new"), currentPassword: "Correct-Horse-9" });
        assert.equal(changed.body.data.emailVerified, false);
    });
});
