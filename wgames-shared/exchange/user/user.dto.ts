import { UserRoleEnum, isUserRole } from './user-role.enum.js';
import { isSkin, type Skin } from '../game/skin.type.js';
import { isIsoDateString, isNonEmptyString, isRecord } from '../../util/validator/primitives.validator.js';

export type UserDto = {
    id: string;
    email: string;
    displayName: string;
    role: UserRoleEnum;
    /** The player turned ads off. */
    adsOff: boolean;
    /** The player opened the link sent to their current address. */
    emailVerified: boolean;
    /** The board skin, one the player's streak has earned. */
    skin: Skin;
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
        && typeof payload['emailVerified'] === 'boolean'
        && isSkin(payload['skin'])
        && isIsoDateString(payload['createdAt'])
        && isIsoDateString(payload['updatedAt']);
};
