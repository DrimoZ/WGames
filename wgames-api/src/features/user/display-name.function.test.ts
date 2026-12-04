import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isOffensiveName } from "./display-name.function";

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
