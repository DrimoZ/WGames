import { DtoValidationError } from "../error/validation.error.js";

export type Validator<TDto> = (payload: unknown) => payload is TDto;

export const validateDto = <TDto>(
    dtoName: string,
    validator: Validator<TDto>,
    payload: unknown,
): TDto => {
    if (!validator(payload)) {
        throw new DtoValidationError(dtoName, ["Payload does not match expected runtime shape."]);
    }

    return payload;
};