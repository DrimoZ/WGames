import { Router } from "express";
import { gamesController } from "../../features/game/games.controller";
import { resolvePlayer } from "../middleware/resolve-player.middleware";

const gamesRouter = Router();

gamesRouter.get("/",      gamesController.listGames);
gamesRouter.get("/:slug", gamesController.getGame);
gamesRouter.get("/:slug/stats", resolvePlayer(), gamesController.getStats);
gamesRouter.get("/:slug/leaderboard", resolvePlayer(), gamesController.getLeaderboard);
gamesRouter.get("/:slug/archive", resolvePlayer(), gamesController.getArchive);

// The only route that creates a guest: starting a game is the first thing a new player does.
gamesRouter.post("/:slug/sessions", resolvePlayer({ createGuest: true }), gamesController.startSession);

const sessionsRouter = Router();

sessionsRouter.use(resolvePlayer());
sessionsRouter.get( "/:id",         gamesController.getSession);
sessionsRouter.post("/:id/guesses", gamesController.submitGuess);
sessionsRouter.post("/:id/abandon", gamesController.abandonSession);

export { gamesRouter, sessionsRouter };
