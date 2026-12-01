import { Router } from "express";
import { UserRoleEnum } from "@wgames/shared";
import { requireAuth, requireRole } from "../middleware/auth.middleware";
import { usersController } from "../../features/user/user.controller";
import { gamesController } from "../../features/game/games.controller";

const usersRouter = Router();

usersRouter.get(    "/me",          requireAuth(), usersController.getMe);
usersRouter.patch(  "/me",          requireAuth(), usersController.updateMe);
usersRouter.patch(  "/me/password", requireAuth(), usersController.changeMyPassword);
usersRouter.delete( "/me",          requireAuth(), usersController.deleteMe);
usersRouter.get(    "/me/games",    requireAuth(), gamesController.getHistory);
usersRouter.get(    "/me/calendar", requireAuth(), gamesController.getCalendar);
usersRouter.get(    "/me/export",   requireAuth(), usersController.exportMe);
usersRouter.post(   "/me/email/verification", requireAuth(), usersController.sendVerification);

const requireAdmin = [requireAuth(), requireRole(UserRoleEnum.ADMIN)];

usersRouter.post(   "/",          ...requireAdmin, usersController.createUser);
usersRouter.get(    "/",          ...requireAdmin, usersController.listUsers);
usersRouter.get(    "/:id",       ...requireAdmin, usersController.getUserById);
usersRouter.patch(  "/:id",       ...requireAdmin, usersController.updateUser);
usersRouter.patch(  "/:id/role",  ...requireAdmin, usersController.updateUserRole);
usersRouter.delete( "/:id",       ...requireAdmin, usersController.deleteUser);

export { usersRouter };