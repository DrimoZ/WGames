import { MigrationBuilder } from "node-pg-migrate";

export const shorthands = undefined;

/** The name without case nor accents, so "Éléa" and "elea" are the same player to a reader. */
const key = (column: string) => `lower(regexp_replace(normalize(${column}, NFD), '[\\u0300-\\u036f]', '', 'g'))`;

// Guests are never listed: their generated names stay out of the rule.
export async function up(pgm: MigrationBuilder): Promise<void> {
    // The oldest account keeps the name, the others get the first free number.
    pgm.sql(`
        DO $$
        DECLARE
            duplicate record;
            candidate text;
            n int;
        BEGIN
            FOR duplicate IN
                SELECT id, display_name FROM (
                    SELECT id, display_name,
                           row_number() OVER (PARTITION BY ${key("display_name")} ORDER BY created_at, id) AS rank
                    FROM users WHERE role <> 'GUEST'
                ) ranked
                WHERE rank > 1
            LOOP
                n := 2;
                LOOP
                    candidate := left(duplicate.display_name, 70) || ' ' || n;
                    EXIT WHEN NOT EXISTS (
                        SELECT 1 FROM users WHERE role <> 'GUEST' AND ${key("display_name")} = ${key("candidate")}
                    );
                    n := n + 1;
                END LOOP;
                UPDATE users SET display_name = candidate WHERE id = duplicate.id;
            END LOOP;
        END $$;
    `);
    pgm.sql(`CREATE UNIQUE INDEX uq_users_display_name ON users ((${key("display_name")})) WHERE role <> 'GUEST'`);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.sql("DROP INDEX uq_users_display_name");
}
