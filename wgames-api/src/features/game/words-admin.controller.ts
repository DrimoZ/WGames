import { AppError, isLanguage } from "@wgames/shared";
import type { Language } from "@wgames/shared";
import type { HttpNext, HttpRequest, HttpResponse } from "../../api/util/http.type";
import { getRequestId } from "../../api/util/request.id.util";
import { apiResponseBuilder } from "../../api/util/response-builder.class";
import { dailyWordRepository } from "./lexiq/daily-word.repository";
import { normalizeWord } from "./lexiq/lexiq-engine";
import { wordRepository } from "./lexiq/word.repository";
import { parisDateKey } from "./paris-date.function";

/** The words of the day to come. Every route answers with the updated list of the language. */
class WordsAdminController {
    public list = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            await sendSchedule(req, res, requireLanguage(req.query["language"]));
        } catch (error) { next(error); }
    };

    public replace = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { language, length, dateKey } = body(req);
            const day = typeof dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : null;
            // Today's word stays: games may be under way.
            if (!day || day <= parisDateKey() || typeof length !== "number" || !Number.isInteger(length)) {
                throw AppError.badRequest("Only a coming day can change.", "INVALID_DAY");
            }
            const target = requireLanguage(language);
            if (!(await dailyWordRepository.replaceDay(target, length, day))) {
                throw AppError.notFound("No scheduled day to change, or no word left.", "NOTHING_TO_REPLACE");
            }
            await sendSchedule(req, res, target);
        } catch (error) { next(error); }
    };

    public ban = async (req: HttpRequest, res: HttpResponse, next: HttpNext): Promise<void> => {
        try {
            const { language, word } = body(req);
            const target = requireLanguage(language);
            if (typeof word !== "string" || !(await wordRepository.ban(target, normalizeWord(word)))) {
                throw AppError.notFound("This word is not in the word list.", "UNKNOWN_WORD");
            }
            await dailyWordRepository.replaceRetired(parisDateKey());
            await sendSchedule(req, res, target);
        } catch (error) { next(error); }
    };
}

async function sendSchedule(req: HttpRequest, res: HttpResponse, language: Language): Promise<void> {
    const words = await dailyWordRepository.listFrom(language, parisDateKey());
    res.status(200).json(apiResponseBuilder.success(words, getRequestId(req)));
}

function body(req: HttpRequest): Record<string, unknown> {
    return (req.body ?? {}) as Record<string, unknown>;
}

function requireLanguage(value: unknown): Language {
    if (!isLanguage(value)) throw AppError.badRequest("Unknown language.", "INVALID_LANGUAGE");
    return value;
}

export const wordsAdminController = new WordsAdminController();
