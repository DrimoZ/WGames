import { Router } from "express";
import { statusService } from "../../features/status/status.service";
import { apiResponseBuilder } from "../util/response-builder.class";
import { getRequestId } from "../util/request.id.util";

const statusRouter = Router();

/** What the uptime monitor sees, for the public status page. */
statusRouter.get("/", async (req, res, next) => {
    try {
        res.status(200).json(apiResponseBuilder.success(await statusService.get(), getRequestId(req)));
    } catch (error) { next(error); }
});

export { statusRouter };
