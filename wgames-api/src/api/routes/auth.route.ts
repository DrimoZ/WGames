import { Router } from "express";
import { authController } from "../../features/user/auth/auth.controller";
import { requireAuth } from "../middleware/auth.middleware";

const authRouter = Router();

authRouter.post("/guest", authController.guest);
authRouter.post("/register", authController.register);
authRouter.post("/login",    authController.login);
authRouter.post("/password/forgot", authController.forgotPassword);
authRouter.post("/password/reset",  authController.resetPassword);
authRouter.post("/email/verify",    authController.verifyEmail);

// The refresh token travels in an HttpOnly cookie, never in the body.
authRouter.post("/refresh",  authController.refresh);

// No requireAuth() on purpose: logout must work with an expired access token,
// the refresh cookie is enough to find the session to revoke.
authRouter.post("/logout",   authController.logout);

authRouter.post("/logout-all", requireAuth(), authController.logoutAll);
authRouter.get( "/me",         requireAuth(), authController.me);

export { authRouter };