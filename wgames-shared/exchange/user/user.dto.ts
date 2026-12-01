import { UserRoleEnum, isUserRole } from './user-role.enum.js';
import { isIsoDateString, isNonEmptyString, isRecord } from '../../util/validator/primitives.validator.js';

export type UserDto = {
    id: string;
    email: string;
    displayName: string;
    role: UserRoleEnum;
    /** The player turned ads off. */
    adsOff: boolean;
    createdAt: string;
    updatedAt: string;
};

export const isUserDto = (payload: unknown): payload is UserDto => {
    if (!isRecord(payload)) return false;

    return isNonEmptyString(payload['id'])
        && isNonEmptyString(payload['email'])
        && isNonEmptyString(payload['displayName'])
        && isUserRole(payload['role'])
        && typeof payload['adsOff'] === 'boolean'
        && isIsoDateString(payload['createdAt'])
        && isIsoDateString(payload['updatedAt']);
};
