import type { HttpNext, HttpRequest, HttpResponse } from "../../api/util/http.type";
import { AppError, isLanguage, isSkin } from "@wgames/shared";
import { config } from "../../system/config/config";
import { gameRepository } from "../game/game.repository";
import { parseMarkGrid, renderGridPng, IMAGE_HEIGHT, IMAGE_WIDTH } from "./grid-image.function";

// The image only depends on its URL.
const IMAGE_CACHE = "public, max-age=31536000, immutable";

const escapeHtml = (text: string): string =>
    text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * A shared result: link previews read its Open Graph tags (title and an image of the marks, never the
 * letters), people are sent on to the game.
 */
class ShareController {
    public page = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const game = await gameRepository.findBySlug(String(req.params["slug"]));
            const grid = parseMarkGrid(req.query["g"]);
            const language = req.query["lang"];
            const number = Number(req.query["n"]);
            if (!game || !grid || !isLanguage(language)) throw AppError.notFound("Nothing to share here.", "SHARE_NOT_FOUND");

            const won = grid.at(-1)!.every((mark) => mark === 2);
            const name = game.config["mode"] === "hardcore" ? "Lexiq hard" : "Lexiq";
            const puzzle = Number.isInteger(number) && number > 0 ? ` #${number}` : "";
            const title = `${name}${puzzle} (${language.toUpperCase()}) ${won ? grid.length : "X"}/${Number(game.config["maxAttempts"])}`;

            const playUrl = `${config.api.webUrl}/play/${encodeURIComponent(game.slug)}?lang=${language}`;
            // Behind a shared cache, a forged Host header must not end up in the page: API_URL wins when set.
            const apiBase = config.api.publicUrl ?? `${req.protocol}://${req.get("host")}${req.baseUrl.replace(/\/share$/, "")}`;
            const skin = isSkin(req.query["s"]) ? `&s=${req.query["s"]}` : "";
            const imageUrl = `${apiBase}/share/image.png?g=${req.query["g"]}${skin}`;

            res.type("html").send(`<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${language === "fr" ? "Trouveras-tu le mot du jour ?" : "Can you find today's word?"}">
<meta property="og:image" content="${escapeHtml(imageUrl)}">
<meta property="og:image:width" content="${IMAGE_WIDTH}">
<meta property="og:image:height" content="${IMAGE_HEIGHT}">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${escapeHtml(playUrl)}">
</head>
<body><a href="${escapeHtml(playUrl)}">${escapeHtml(title)}</a></body>
</html>`);
        } catch (error) { next(error); }
    };

    public image = (req: HttpRequest, res: HttpResponse, next: HttpNext): void => {
        try {
            const grid = parseMarkGrid(req.query["g"]);
            if (!grid) throw AppError.notFound("Nothing to draw here.", "SHARE_NOT_FOUND");
            const skin = isSkin(req.query["s"]) ? req.query["s"] : undefined;
            res.set("Cache-Control", IMAGE_CACHE).type("png").send(renderGridPng(grid, skin));
        } catch (error) { next(error); }
    };
}

export const shareController = new ShareController();
