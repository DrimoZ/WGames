import { Router } from "express";
import { shareController } from "../../features/share/share.controller";

const shareRouter = Router();

// Before /:slug, or "image.png" would be read as a game.
shareRouter.get("/image.png", shareController.image);
shareRouter.get("/:slug", shareController.page);

export { shareRouter };
