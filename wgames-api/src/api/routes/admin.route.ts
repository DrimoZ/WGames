import { Router } from "express";
import { UserRoleEnum } from "@wgames/shared";
import { requireAuth, requireRole } from "../middleware/auth.middleware";
import { wordsAdminController } from "../../features/game/words-admin.controller";

const adminRouter = Router();

adminRouter.use(requireAuth(), requireRole(UserRoleEnum.ADMIN));

adminRouter.get( "/words",         wordsAdminController.list);
adminRouter.post("/words/replace", wordsAdminController.replace);
adminRouter.post("/words/ban",     wordsAdminController.ban);

export { adminRouter };
