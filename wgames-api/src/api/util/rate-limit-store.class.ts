export type RateLimitStore = {
    get(key: string): number[] | undefined;
    set(key: string, value: number[]): void;
    delete(key: string): void;
    keys(): IterableIterator<string>;
    readonly size: number;
}

export class InMemoryRateLimitStore implements RateLimitStore {
    private readonly _map = new Map<string, number[]>();

    public get(key: string): number[] | undefined { return this._map.get(key); }
    public set(key: string, value: number[]): void { this._map.set(key, value); }
    public delete(key: string): void { this._map.delete(key); }
    public keys(): IterableIterator<string> { return this._map.keys(); }
    public get size(): number { return this._map.size; }
}