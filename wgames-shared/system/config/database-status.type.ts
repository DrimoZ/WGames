export type DatabaseStatus =
    | { connected: false; attempted: false }
    | { connected: false; attempted: true; reason: 'not_configured' }
    | { connected: false; attempted: true; reason: 'connection_failed' | 'migration_failed'; error: string; failedAt: Date }
    | { connected: true;  attempted: true; reason: 'connected'; connectedAt: Date; profile: string };