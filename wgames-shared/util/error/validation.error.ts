export class DtoValidationError extends Error {
    public readonly details: string[];

    public constructor(dtoName: string, details: string[]) {
        super(`Invalid DTO payload for \"${dtoName}\".`);
        this.name = "DtoValidationError";
        this.details = details;
    }
}