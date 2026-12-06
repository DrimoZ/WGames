// Names are public in the ranking.
// ponytail: whole words only, so "Constance" passes, and so does "c0nnard". An administrator renames what slips through.
const BLOCKED = new Set(
    ("batard bite bougnoule chatte chintok con connard connasse conne couille couilles cul encule enculer fdp gouine " +
        "negre negresse negro nique niquer ntm pede putain pute salaud salope tapette youpin " +
        "asshole bitch chink cunt dyke fag faggot fuck fucker fucking heil hitler kike motherfucker nazi nigga nigger " +
        "paki pedophile penis porn porno rapist retard shit slut spic vagina whore").split(" "),
);

/**
 * Control, invisible and direction marks (a zero width space, U+202E that flips the text after it) let a
 * name look empty or read backwards in the ranking. A name also needs a letter or a digit to be a name.
 */
export function isUnreadableName(name: string): boolean {
    return /[\p{C}\p{Zl}\p{Zp}]/u.test(name) || !/[\p{L}\p{N}]/u.test(name);
}

// What only the team may be called, as the ranking would show it as official.
const RESERVED = new Set(["admin", "administrator", "administrateur", "moderator", "moderateur", "support", "staff", "system", "wgames", "wgames team"]);

export function isReservedName(name: string): boolean {
    const key = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    return RESERVED.has(key);
}

export function isOffensiveName(name: string): boolean {
    const key = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    // The joined form catches spaced out letters: "f u c k".
    return BLOCKED.has(key.replace(/[^a-z]/g, "")) || key.split(/[^a-z]+/).some((word) => BLOCKED.has(word));
}
