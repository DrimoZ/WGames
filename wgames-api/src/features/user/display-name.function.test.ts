import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isOffensiveName, isReservedName, isUnreadableName } from "./display-name.function";

describe("unreadable names", () => {
    it("are refused when invisible, reversed or without a letter", () => {
        for (const name of ["​​", "Ann​a", "Bob‮lleh", "a\u0007b", "!!"]) {
            assert.equal(isUnreadableName(name), true, JSON.stringify(name));
        }
    });

    it("keep names with accents, spaces, digits and emoji", () => {
        for (const name of ["Éléonore", "Jean-Pierre", "Zoé 42", "Léa 🙂", "李雷"]) {
            assert.equal(isUnreadableName(name), false, name);
        }
    });
});

describe("reserved names", () => {
    it("belong to the team, whatever the case, accents or separators", () => {
        for (const name of ["Admin", "ADMIN", "Wgames", "Administrateur", "Support", "wgames_team"]) {
            assert.equal(isReservedName(name), true, name);
        }
    });

    it("do not catch a name that only contains one", () => {
        for (const name of ["Admiral", "Adminton", "Supporter", "Léa Admin"]) {
            assert.equal(isReservedName(name), false, name);
        }
    });
});

describe("offensive names", () => {
    it("are caught whatever the case, accents, digits or spacing", () => {
        for (const name of ["Connard", "PÉDÉ", "super nazi 88", "nazi88", "f u c k", "Big_Shit"]) {
            assert.equal(isOffensiveName(name), true, name);
        }
    });

    it("do not catch names that merely contain such letters", () => {
        for (const name of ["Constance", "Dick", "Cassandre", "Scunthorpe", "Nazim", "Éléonore"]) {
            assert.equal(isOffensiveName(name), false, name);
        }
    });
});
