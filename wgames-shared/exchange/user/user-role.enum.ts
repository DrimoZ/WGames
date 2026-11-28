export enum UserRoleEnum {
    GUEST  = "GUEST",
    USER   = "USER",
    ADMIN  = "ADMIN",
}

export const isUserRole = (value: unknown): value is UserRoleEnum =>
    Object.values(UserRoleEnum).includes(value as UserRoleEnum);