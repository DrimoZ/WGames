import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inflateSync } from "node:zlib";
import { IMAGE_HEIGHT, IMAGE_WIDTH, parseMarkGrid, renderGridPng } from "./grid-image.function";

/** Reads the RGB pixels back from the PNG, the way an image viewer would. */
function decode(png: Buffer): { width: number; height: number; pixel: (x: number, y: number) => number[] } {
    assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);

    const idatLength = png.readUInt32BE(33);
    assert.equal(png.toString("ascii", 37, 41), "IDAT");
    const raw = inflateSync(png.subarray(41, 41 + idatLength));
    assert.equal(raw.length, (width * 3 + 1) * height);

    return {
        width,
        height,
        pixel: (x, y) => [...raw.subarray(y * (width * 3 + 1) + 1 + x * 3, y * (width * 3 + 1) + 1 + x * 3 + 3)],
    };
}

describe("parseMarkGrid", () => {
    it("reads rows of marks", () => {
        assert.deepEqual(parseMarkGrid("00102.22222"), [[0, 0, 1, 0, 2], [2, 2, 2, 2, 2]]);
    });

    it("refuses anything else, so nothing but marks reaches the page", () => {
        for (const raw of [undefined, "", "00", "00103", "00102.2222", "abcde", "00102.<b>", "0".repeat(11), Array(11).fill("22222").join(".")]) {
            assert.equal(parseMarkGrid(raw), null, String(raw));
        }
    });
});

describe("renderGridPng", () => {
    it("draws a 1200x630 image with the right spot filled in mustard", () => {
        const image = decode(renderGridPng([[2, 0, 1, 0, 0], [2, 2, 2, 2, 2]]));
        assert.equal(image.width, IMAGE_WIDTH);
        assert.equal(image.height, IMAGE_HEIGHT);

        // Corner: background. Middle of the bottom row: a right spot.
        assert.deepEqual(image.pixel(5, 5), [0x17, 0x18, 0x1a]);
        assert.deepEqual(image.pixel(600, 315 + 60), [0xe8, 0xb9, 0x31]);
    });

    it("fills the right spot with the skin's color", () => {
        const image = decode(renderGridPng([[2, 2, 2, 2, 2]], "stamp"));
        assert.deepEqual(image.pixel(600, 315), [0xc8, 0x3c, 0x29]);
    });
});
