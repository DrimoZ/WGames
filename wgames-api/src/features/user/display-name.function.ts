// Names are public in the ranking.
// ponytail: whole words only, so "Constance" passes, and so does "c0nnard". An administrator renames what slips through.
const BLOCKED = new Set(
    ("batard bite bougnoule chatte chintok con connard connasse conne couille couilles cul encule enculer fdp gouine " +
        "negre negresse negro nique niquer ntm pede putain pute salaud salope tapette youpin " +
        "asshole bitch chink cunt dyke fag faggot fuck fucker fucking heil hitler kike motherfucker nazi nigga nigger " +
        "paki pedophile penis porn porno rapist retard shit slut spic vagina whore").split(" "),
);

export function isOffensiveName(name: string): boolean {
    const key = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    // The joined form catches spaced out letters: "f u c k".
    return BLOCKED.has(key.replace(/[^a-z]/g, "")) || key.split(/[^a-z]+/).some((word) => BLOCKED.has(word));
}
