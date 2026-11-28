export type RuntimeTarget = {
    start: () => Promise<void>;
    stop: () => Promise<void>;
}