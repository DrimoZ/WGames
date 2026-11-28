import { Router } from "express";
import { usersRouter } from "./routes/user.route";
import { authRouter } from "./routes/auth.route";
import { resolvePlayer } from "./middleware/resolve-player.middleware";
import { gamesRouter } from "./routes/game.route";


export function createApiRouter(): Router {
    const router = Router();

    router.use("/games", resolvePlayer(), gamesRouter);
    
    router.use("/auth",  authRouter);
    router.use("/users", usersRouter);

    return router;
}