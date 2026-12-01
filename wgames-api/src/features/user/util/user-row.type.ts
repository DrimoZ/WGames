import { UserRoleEnum, type Skin } from "@wgames/shared";

export type PublicUserRow = {
    id: string;
    email: string;
    display_name: string;
    role: UserRoleEnum;
    ads_off: boolean;
    email_verified_at: Date | null;
    skin: Skin;
    created_at: Date;
    updated_at: Date;
};

export type UserRow = PublicUserRow & {
    password_hash: string;
    tokens_valid_after: Date;
};

export type UserAuthStateRow = {
    id: string;
    email: string;
    role: UserRoleEnum;
    tokens_valid_after: Date;
};

export type CreateUserRecord = {
    email: string;
    displayName: string;
    passwordHash: string;
    role: UserRoleEnum;
};

export type UpdateUserRecord = {
    email?: string;
    displayName?: string;
    passwordHash?: string;
    role?: UserRoleEnum;
    adsOff?: boolean;
    skin?: Skin;
};