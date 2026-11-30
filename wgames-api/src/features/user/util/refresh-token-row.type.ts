export type RefreshTokenRow = {
    id: string;
    token_hash: string;
    user_id: string;
    family_id: string;
    expires_at: Date;
    revoked_at: Date | null;
    /** The token issued when this one was rotated. */
    replaced_by: string | null;
    created_at: Date;
};

export type CreateRefreshTokenRecord = {
    tokenHash: string;
    userId: string;
    familyId: string;
    expiresAt: Date;
};