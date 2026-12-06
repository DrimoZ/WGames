import { Router } from "express";
import { usersRouter } from "./routes/user.route";
import { authRouter } from "./routes/auth.route";
import { gamesRouter, sessionsRouter } from "./routes/game.route";
import { shareRouter } from "./routes/share.route";
import { adsRouter } from "./routes/ads.route";
import { adminRouter } from "./routes/admin.route";
import { statusRouter } from "./routes/status.route";

export function createApiRouter(): Router {
    const router = Router();

    router.use("/games",    gamesRouter);
    router.use("/sessions", sessionsRouter);
    router.use("/auth",     authRouter);
    router.use("/users",    usersRouter);
    router.use("/share",    shareRouter);
    router.use("/ads",      adsRouter);
    router.use("/admin",    adminRouter);
    router.use("/status",   statusRouter);

    return router;
}
