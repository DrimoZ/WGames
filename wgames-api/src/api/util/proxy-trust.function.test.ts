import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTrustedProxy } from "./proxy-trust.function";

describe("isTrustedProxy", () => {
    const proxies = [{ type: "ip" as const, value: "127.0.0.1" }, { type: "cidr" as const, value: "10.0.0.0/8" }];

    it("matches an address or a range", () => {
        assert.equal(isTrustedProxy("127.0.0.1", proxies), true);
        assert.equal(isTrustedProxy("10.1.2.3", proxies), true);
        assert.equal(isTrustedProxy("192.168.0.1", proxies), false);
    });

    it("matches an IPv4 peer seen by a dual-stack server", () => {
        assert.equal(isTrustedProxy("::ffff:127.0.0.1", proxies), true);
        assert.equal(isTrustedProxy("::ffff:10.9.9.9", proxies), true);
        assert.equal(isTrustedProxy("::1", proxies), false);
    });
});
