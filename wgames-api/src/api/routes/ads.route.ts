import { Router } from "express";
import { adsEnabled } from "../../system/config/config";
import { apiResponseBuilder } from "../util/response-builder.class";
import { getRequestId } from "../util/request.id.util";

const adsRouter = Router();

/** Whether the site shows ads at all. Whether this player turned them off is on their account. */
adsRouter.get("/", (req, res) => {
    res.status(200).json(apiResponseBuilder.success({ enabled: adsEnabled }, getRequestId(req)));
});

export { adsRouter };
