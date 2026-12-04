import type { HttpNext, HttpRequest, HttpResponse } from "../../api/util/http.type";
import type { AuthenticatedRequest } from "../../api/util/authenticated-request.type";
import { getRequestId } from "../../api/util/request.id.util";
import { apiResponseBuilder } from "../../api/util/response-builder.class";
import { gameRepository } from "./game.repository";
import type { GameRow, GameSessionRow } from "./game-row.type";
import type { BaseGameService } from "./base-game-service";
import { lexiqService } from "./lexiq/lexiq.service";
import { alveoService } from "./alveo/alveo.service";
import { hiveRepository } from "./alveo/hive.repository";
import type { TodayAlveoDto, TodayTandemDto } from "@wgames/shared";
import { tandemNumber, tandemService } from "./tandem/tandem.service";

const ANY_LANGUAGE: Language = "fr";
import { AppError, AuthError, isLanguage, LANGUAGES, LEADERBOARD_PERIODS } from "@wgames/shared";
import type { ArchiveEntryDto, CalendarDayDto, TodayDto, TodayGameDto, LetterResult, GameDto, GameEngine, GameHistoryEntryDto, Language, LeaderboardDto, LeaderboardPeriod } from "@wgames/shared";
import { computeStats, rankStreaks, type FinishedSession } from "./game-stats.function";
import { addDays, parisDateKey } from "./paris-date.function";
import { dailyWordRepository } from "./lexiq/daily-word.repository";

const SERVICES: Record<GameEngine, BaseGameService> = {
    lexiq: lexiqService,
    alveo: alveoService,
    tandem: tandemService,
};

const LEADERBOARD_SIZE = 10;
const HISTORY_SIZE = 20;
// ponytail: the last 60 days only, add paging when the archive grows past what one list shows.
const ARCHIVE_SIZE = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class GamesController {
    public listGames = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const rows = await gameRepository.findAll();
            res.status(200).json(apiResponseBuilder.success(rows.map(toGameDto), getRequestId(req)));
        } catch (error) { next(error); }
    };

    public getGame = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const game = await findGame(req);
            res.status(200).json(apiResponseBuilder.success(toGameDto(game), getRequestId(req)));
        } catch (error) { next(error); }
    };

    public startSession = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const game = await findGame(req);
            const body = req.body as { language?: unknown; date?: unknown } | undefined;
            const language = languageOf(game, requireLanguage(body?.language));
            const session = await SERVICES[game.engine].startSession(game, playerId(req), language, body?.date);
            res.status(200).json(apiResponseBuilder.success(session, getRequestId(req)));
        } catch (error) { next(error); }
    };

    /** A player who never played gets empty stats, not an error. */
    public getStats = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const game = await findGame(req);
            const language = languageOf(game, requireLanguage(req.query["language"]));
            const user = (req as Partial<AuthenticatedRequest>).user;
            const sessions = user ? await gameRepository.findFinishedSessions(game.id, user.sub, language) : [];

            const stats = computeStats(
                sessions.map((row) => ({ status: row.status as FinishedSession["status"], score: row.score, dateKey: row.date_key })),
                Number(game.config["maxAttempts"]) || 0,
                parisDateKey(),
            );
            res.status(200).json(apiResponseBuilder.success(stats, getRequestId(req)));
        } catch (error) { next(error); }
    };

    /** The signed in player's last finished games, `?limit=` up to 50. */
    public getHistory = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const limit = Math.min(Math.max(Number(req.query["limit"]) || HISTORY_SIZE, 1), 50);
            const rows = await gameRepository.findHistory(playerId(req), limit);
            const entries: GameHistoryEntryDto[] = rows.map((row) => ({
                sessionId: row.id,
                slug: row.slug,
                language: row.language,
                status: row.status,
                score: row.score,
                puzzleNumber: row.puzzle_number,
                answer: row.answer,
                marks: (row.guesses ?? []).map((guess) => guess.result),
                words: row.words,
                endedAt: row.ended_at.toISOString(),
            }));
            res.status(200).json(apiResponseBuilder.success(entries, getRequestId(req)));
        } catch (error) { next(error); }
    };

    /** The signed in player's daily games of a month, `?month=YYYY-MM` (this month in Paris by default). */
    public getCalendar = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const language = requireLanguage(req.query["language"]);
            const month = req.query["month"] ?? parisDateKey().slice(0, 7);
            if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
                throw AppError.badRequest("The month must be YYYY-MM.", "INVALID_MONTH");
            }
            const rows = await gameRepository.findCalendar(playerId(req), language, `${month}-01`, `${month}-31`);
            const days: CalendarDayDto[] = rows.map((row) => ({
                dateKey: row.date_key,
                slug: row.slug,
                status: row.status,
                score: row.score,
            }));
            res.status(200).json(apiResponseBuilder.success(days, getRequestId(req)));
        } catch (error) { next(error); }
    };

    /** Where the player stands on each daily game today. Reads only: it starts no game and makes no guest. */
    public getToday = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const language = requireLanguage(req.query["language"]);
            const userId = (req as Partial<AuthenticatedRequest>).user?.sub ?? null;
            const dateKey = parisDateKey();
            // The word games here, Alveo apart: their summaries differ.
            const dailies = (await gameRepository.findAll())
                .filter((game) => game.engine === "lexiq" && game.status === "active" && game.config["mode"] === "daily");

            const games = await Promise.all(dailies.map(async (game): Promise<TodayGameDto> => {
                const wordLength = Number(game.config["wordLength"]);
                const [word, session] = await Promise.all([
                    dailyWordRepository.findForDate(language, wordLength, dateKey),
                    userId ? gameRepository.findDailySession(game.id, userId, language, dateKey) : null,
                ]);
                // ponytail: reads the Lexiq state directly, a per-engine summary when a second engine has daily games.
                const guesses = (session?.state["guesses"] as { result: LetterResult[] }[] | undefined) ?? [];
                const finished = session !== null && session.status !== "playing";
                return {
                    slug: game.slug,
                    wordLength,
                    maxAttempts: Number(game.config["maxAttempts"]),
                    puzzleNumber: word?.number ?? null,
                    status: session?.status ?? null,
                    score: session?.score ?? null,
                    attempts: guesses.length,
                    marks: finished ? guesses.map((guess) => guess.result) : null,
                };
            }));

            const today: TodayDto = {
                dateKey,
                games,
                alveo: await todayAlveo(language, dateKey, userId),
                tandem: await todayTandem(dateKey, userId),
            };
            res.status(200).json(apiResponseBuilder.success(today, getRequestId(req)));
        } catch (error) { next(error); }
    };

    /** Past words of the day of an archive game, newest first, with the player's replay of each. */
    public getArchive = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const game = await findGame(req);
            const language = requireLanguage(req.query["language"]);
            if (game.config["mode"] !== "archive") {
                throw AppError.badRequest("Only archive games list past words.", "NOT_AN_ARCHIVE_GAME");
            }
            const userId = (req as Partial<AuthenticatedRequest>).user?.sub ?? null;
            const rows = await gameRepository.findArchive(
                game.id, language, Number(game.config["wordLength"]), parisDateKey(), userId, ARCHIVE_SIZE,
            );
            const entries: ArchiveEntryDto[] = rows.map((row) => ({
                dateKey: row.date_key,
                puzzleNumber: row.number,
                status: row.status,
                score: row.score,
                answer: row.answer,
                marks: row.guesses?.map((guess) => guess.result) ?? null,
            }));
            res.status(200).json(apiResponseBuilder.success(entries, getRequestId(req)));
        } catch (error) { next(error); }
    };

    /**
     * Ranking of a daily game, `?period=` day (default), week (the last 7 days) or streak.
     * Public: names are the ones players chose to show.
     */
    public getLeaderboard = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const game = await findGame(req);
            const language = requireLanguage(req.query["language"]);
            const period = req.query["period"] ?? "day";
            if (!LEADERBOARD_PERIODS.includes(period as LeaderboardPeriod)) {
                throw AppError.badRequest(`The period must be one of: ${LEADERBOARD_PERIODS.join(", ")}.`, "INVALID_PERIOD");
            }
            // The ranking counts guesses, which only mean something in the word games.
            if (game.engine !== "lexiq" || game.config["mode"] !== "daily") {
                throw AppError.badRequest("Only daily games have a ranking.", "NOT_A_DAILY_GAME");
            }

            const userId = (req as Partial<AuthenticatedRequest>).user?.sub ?? null;
            const dateKey = parisDateKey();
            const weekStart = addDays(dateKey, -6);
            const rows = period === "streak"
                ? rankStreaks(await gameRepository.findDailyResults(game.id, language), dateKey, LEADERBOARD_SIZE, userId)
                : await gameRepository.findRanking(
                    period as "day" | "week", game.id, language, dateKey, weekStart, LEADERBOARD_SIZE, userId,
                );

            const entries = rows.map((row) => ({
                rank: row.rank,
                displayName: row.display_name,
                score: row.score,
                durationSeconds: row.duration_seconds,
                isMe: row.user_id === userId,
            }));
            const leaderboard: LeaderboardDto = {
                period: period as LeaderboardPeriod,
                dateKey,
                players: rows[0]?.players ?? 0,
                top: entries.filter((entry) => entry.rank <= LEADERBOARD_SIZE),
                me: entries.find((entry) => entry.isMe) ?? null,
            };
            res.status(200).json(apiResponseBuilder.success(leaderboard, getRequestId(req)));
        } catch (error) { next(error); }
    };

    public getSession = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const userId = playerId(req);
            const { session, game } = await findSession(req);
            const dto = await SERVICES[game.engine].getSession(session, game, userId);
            res.status(200).json(apiResponseBuilder.success(dto, getRequestId(req)));
        } catch (error) { next(error); }
    };

    public submitGuess = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const userId = playerId(req);
            const { session, game } = await findSession(req);
            const dto = await SERVICES[game.engine].submitAction(session, game, userId, req.body);
            res.status(200).json(apiResponseBuilder.success(dto, getRequestId(req)));
        } catch (error) { next(error); }
    };

    public abandonSession = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const userId = playerId(req);
            const { session, game } = await findSession(req);
            const dto = await SERVICES[game.engine].abandonSession(session, game, userId);
            res.status(200).json(apiResponseBuilder.success(dto, getRequestId(req)));
        } catch (error) { next(error); }
    };
}

async function todayAlveo(language: Language, dateKey: string, userId: string | null): Promise<TodayAlveoDto | null> {
    const game = (await gameRepository.findAll()).find((row) => row.engine === "alveo" && row.status === "active");
    const hive = game ? await hiveRepository.findForDate(language, dateKey) : null;
    if (!game || !hive) return null;

    const session = userId ? await gameRepository.findDailySession(game.id, userId, language, dateKey) : null;
    const state = session?.state as { goal?: number; guesses?: string[] } | undefined;
    return {
        puzzleNumber: hive.number,
        status: session?.status ?? null,
        points: session?.score ?? 0,
        goal: state?.goal ?? null,
        words: state?.guesses?.length ?? 0,
    };
}

async function todayTandem(dateKey: string, userId: string | null): Promise<TodayTandemDto | null> {
    const game = (await gameRepository.findAll()).find((row) => row.engine === "tandem" && row.status === "active");
    if (!game) return null;

    const session = userId ? await gameRepository.findDailySession(game.id, userId, ANY_LANGUAGE, dateKey) : null;
    return { puzzleNumber: tandemNumber(dateKey), status: session?.status ?? null, seconds: session?.score ?? null };
}

/** A game without words is played once a day whatever the site language: its sessions share one. */
function languageOf(game: GameRow, requested: Language): Language {
    return game.config["anyLanguage"] === true ? ANY_LANGUAGE : requested;
}

function toGameDto(row: GameRow): GameDto {
    return {
        id:          row.id,
        slug:        row.slug,
        displayName: row.display_name,
        description: row.description,
        engine:      row.engine,
        status:      row.status,
        config:      row.config,
        sortOrder:   row.sort_order,
    };
}

function requireLanguage(language: unknown): Language {
    if (!isLanguage(language)) {
        throw AppError.badRequest(`The language must be one of: ${LANGUAGES.join(", ")}.`, "UNSUPPORTED_LANGUAGE", {
            supported: LANGUAGES,
        });
    }
    return language;
}

function playerId(req: HttpRequest): string {
    const user = (req as Partial<AuthenticatedRequest>).user;
    if (!user) throw AuthError.missingToken();
    return user.sub;
}

async function findGame(req: HttpRequest): Promise<GameRow> {
    const game = await gameRepository.findBySlug(String(req.params["slug"]));
    if (!game) throw AppError.notFound("Game not found.", "GAME_NOT_FOUND");
    return game;
}

async function findSession(req: HttpRequest): Promise<{ session: GameSessionRow; game: GameRow }> {
    const id = String(req.params["id"]);
    // Not a UUID: Postgres would reject the cast with a 500.
    const session = UUID.test(id) ? await gameRepository.findSessionById(id) : null;
    if (!session) throw AppError.notFound("Session not found.", "SESSION_NOT_FOUND");

    const game = await gameRepository.findById(session.game_id);
    return { session, game: game! };
}

export const gamesController = new GamesController();
