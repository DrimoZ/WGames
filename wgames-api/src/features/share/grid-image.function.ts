import { crc32, deflateSync } from "node:zlib";
import { DEFAULT_SKIN, type Skin } from "@wgames/shared";

/** One row per guess: 0 not in the word, 1 wrong spot, 2 right spot. Never the letters. */
export type MarkGrid = number[][];

export const IMAGE_WIDTH = 1200;
export const IMAGE_HEIGHT = 630;

type Rgb = readonly [number, number, number];

// The board in its dark theme: slate, mustard, coral.
const BACKGROUND: Rgb = [0x17, 0x18, 0x1a];
const EDGE: Rgb = [0x34, 0x36, 0x3b];
/** Right spot and wrong spot of each skin, as the dark theme draws them. */
const SKIN_COLORS: Record<Skin, { correct: Rgb; present: Rgb }> = {
    highlighter: { correct: [0xe8, 0xb9, 0x31], present: [0xff, 0x7a, 0x59] },
    chalk: { correct: [0xf1, 0xa9, 0xa0], present: [0xe8, 0xb9, 0x31] },
    stamp: { correct: [0xc8, 0x3c, 0x29], present: [0xe8, 0xb9, 0x31] },
    forest: { correct: [0x2f, 0x7a, 0x4b], present: [0xf0, 0xa2, 0x4b] },
    ink: { correct: [0xf7, 0xf7, 0xf5], present: [0xff, 0x7a, 0x59] },
};
const ABSENT: Rgb = [0x6c, 0x6f, 0x76];

/**
 * Parses "00102.22222" (rows split by dots) into a grid.
 * @returns null unless every row has the same length, 3 to 10 marks, and there are 1 to 10 rows.
 */
export function parseMarkGrid(raw: unknown): MarkGrid | null {
    if (typeof raw !== "string" || !/^[0-2]{3,10}(\.[0-2]{3,10}){0,9}$/.test(raw)) return null;
    const rows = raw.split(".").map((row) => [...row].map(Number));
    return rows.every((row) => row.length === rows[0]!.length) ? rows : null;
}

/** The grid drawn like the board, as a 1200x630 PNG for link previews. */
export function renderGridPng(grid: MarkGrid, skin: Skin = DEFAULT_SKIN): Buffer {
    const pixels = Buffer.alloc(IMAGE_WIDTH * IMAGE_HEIGHT * 3);
    for (let i = 0; i < pixels.length; i += 3) pixels.set(BACKGROUND, i);

    const rows = grid.length;
    const cols = grid[0]!.length;
    // Tile plus a gap of 12% of it, fitted in the image with a margin.
    const tile = Math.floor(Math.min((IMAGE_WIDTH - 160) / (cols * 1.12), (IMAGE_HEIGHT - 100) / (rows * 1.12)));
    const gap = Math.round(tile * 0.12);
    const left = Math.round((IMAGE_WIDTH - cols * tile - (cols - 1) * gap) / 2);
    const top = Math.round((IMAGE_HEIGHT - rows * tile - (rows - 1) * gap) / 2);

    grid.forEach((row, r) => row.forEach((mark, c) => {
        paintTile(pixels, left + c * (tile + gap), top + r * (tile + gap), tile, mark, SKIN_COLORS[skin]);
    }));

    return encodePng(pixels);
}

function paintTile(pixels: Buffer, x0: number, y0: number, size: number, mark: number, colors: { correct: Rgb; present: Rgb }): void {
    const border = Math.max(2, Math.round(size * 0.05));
    const half = size / 2;
    const ring = size * 0.28;
    const stroke = Math.max(2, size * 0.07);

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            let color: Rgb | null = null;

            if (mark === 2) {
                color = colors.correct;
            } else {
                const onBorder = x < border || y < border || x >= size - border || y >= size - border;
                if (onBorder) color = EDGE;
                // Present: a circle, like the board. Absent: a diagonal stroke.
                else if (mark === 1 && Math.abs(Math.hypot(x - half, y - half) - ring) < stroke / 2) color = colors.present;
                else if (mark === 0 && Math.abs(x + y - size) < stroke * 0.7 && x > size * 0.2 && x < size * 0.8) color = ABSENT;
            }

            if (color) pixels.set(color, ((y0 + y) * IMAGE_WIDTH + x0 + x) * 3);
        }
    }
}

function encodePng(rgb: Buffer): Buffer {
    const rowLength = IMAGE_WIDTH * 3;
    // Each scanline starts with its filter type, 0 (none).
    const raw = Buffer.alloc((rowLength + 1) * IMAGE_HEIGHT);
    for (let y = 0; y < IMAGE_HEIGHT; y++) rgb.copy(raw, y * (rowLength + 1) + 1, y * rowLength, (y + 1) * rowLength);

    const header = Buffer.alloc(13);
    header.writeUInt32BE(IMAGE_WIDTH, 0);
    header.writeUInt32BE(IMAGE_HEIGHT, 4);
    header.set([8, 2, 0, 0, 0], 8); // 8 bits per channel, RGB

    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk("IHDR", header),
        chunk("IDAT", deflateSync(raw)),
        chunk("IEND", Buffer.alloc(0)),
    ]);
}

function chunk(type: string, data: Buffer): Buffer {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
}
