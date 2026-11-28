import { Router } from "express";
import { gamesController } from "../../features/game/games.controller";

const gamesRouter = Router();

gamesRouter.get("/",      gamesController.listGames);
gamesRouter.get("/:slug", gamesController.getGame);

export { gamesRouter };