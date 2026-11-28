import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    // Engine-specific progress (answer, guesses...). Never sent as is to the client.
    pgm.addColumn("game_sessions", {
        state: {
            type: "jsonb",
            notNull: true,
            default: pgm.func("'{}'::jsonb"),
        },
    });

    // Sessions started before this column have no answer and cannot be played.
    pgm.sql(`UPDATE game_sessions SET status = 'abandoned', ended_at = NOW() WHERE status = 'playing'`);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropColumn("game_sessions", "state");
}
