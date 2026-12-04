import { Router } from "express";
import { shareController } from "../../features/share/share.controller";

const shareRouter = Router();

shareRouter.get("/image.png", shareController.image);

// Mounted at /s, outside the API prefix: this is the link players send.
const shortShareRouter = Router();
shortShareRouter.get("/:slug/:code", shareController.page);

export { shareRouter, shortShareRouter };
