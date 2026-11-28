import { Router } from "express";
import { authController } from "../../features/user/auth/auth.controller";
import { requireAuth } from "../middleware/auth.middleware";

const authRouter = Router();

// ── Public ────────────────────────────────────────────────────────────────────
authRouter.post("/guest", authController.guest);
authRouter.post("/register", authController.register);
authRouter.post("/login",    authController.login);

// Cookie HttpOnly — le refresh token ne transite pas dans le body
authRouter.post("/refresh",  authController.refresh);

// Logout ne requiert pas de requireAuth() — on accepte même un token expiré
// Le cookie suffit pour identifier la session à révoquer
authRouter.post("/logout",   authController.logout);

// ── Authentifié ───────────────────────────────────────────────────────────────
authRouter.post("/logout-all", requireAuth(), authController.logoutAll);
authRouter.get( "/me",         requireAuth(), authController.me);

export { authRouter };