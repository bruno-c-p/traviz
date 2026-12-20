import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";

type Rgb = readonly [number, number, number];

type DecodedPng = { width: number; pixelAt: (x: number, y: number) => Rgb };

const appleIconPath = join(import.meta.dir, "..", "..", "public", "apple-icon.png");

const paethPredictor = (left: number, up: number, upLeft: number): number => {
  const estimate = left + up - upLeft;
  const toLeft = Math.abs(estimate - left);
  const toUp = Math.abs(estimate - up);
  const toUpLeft = Math.abs(estimate - upLeft);

  if (toLeft <= toUp && toLeft <= toUpLeft) return left;

  return toUp <= toUpLeft ? up : upLeft;
};

const concatenatedImageData = (png: Buffer): Buffer => {
  const dataChunks: Buffer[] = [];

  for (let offset = 8; offset < png.length; offset += png.readUInt32BE(offset) + 12) {
    if (png.toString("ascii", offset + 4, offset + 8) === "IDAT") {
      dataChunks.push(png.subarray(offset + 8, offset + 8 + png.readUInt32BE(offset)));
    }
  }

  return Buffer.concat(dataChunks);
};

const unfilteredRows = (filtered: Buffer, stride: number, bytesPerPixel: number): Buffer => {
  const height = filtered.length / (stride + 1);
  const pixels = Buffer.alloc(stride * height);

  const byteAt = (row: number, column: number): number =>
    row >= 0 && column >= 0 ? pixels[row * stride + column] : 0;

  for (let row = 0; row < height; row += 1) {
    const filterType = filtered[row * (stride + 1)];

    for (let column = 0; column < stride; column += 1) {
      const left = byteAt(row, column - bytesPerPixel);
      const up = byteAt(row - 1, column);
      const upLeft = byteAt(row - 1, column - bytesPerPixel);

      const predictions = [
        0,
        left,
        up,
        Math.floor((left + up) / 2),
        paethPredictor(left, up, upLeft),
      ];

      pixels[row * stride + column] =
        (filtered[row * (stride + 1) + 1 + column] + predictions[filterType]) & 0xff;
    }
  }

  return pixels;
};

const decodeOpaqueEightBitPng = (png: Buffer): DecodedPng => {
  const width = png.readUInt32BE(16);
  const bitDepth = png[24];
  const opaqueRgbColourType = 2;
  expect(bitDepth).toBe(8);
  expect(png[25]).toBe(opaqueRgbColourType);
  const bytesPerPixel = 3;
  const stride = width * bytesPerPixel;
  const pixels = unfilteredRows(inflateSync(concatenatedImageData(png)), stride, bytesPerPixel);

  return {
    width,
    pixelAt: (x, y) => {
      const start = y * stride + x * bytesPerPixel;

      return [pixels[start], pixels[start + 1], pixels[start + 2]];
    },
  };
};

const relativeLuminance = ([red, green, blue]: Rgb): number =>
  (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;

test("the home screen icon is an opaque light glyph on a dark background, which survives iOS dark icons dropping the background", () => {
  const icon = decodeOpaqueEightBitPng(readFileSync(appleIconPath));
  const corner = icon.pixelAt(2, 2);
  const crossbarCentre = icon.pixelAt(icon.width / 2, Math.round(icon.width * 0.3));

  expect(relativeLuminance(corner)).toBeLessThan(0.1);
  expect(relativeLuminance(crossbarCentre)).toBeGreaterThan(0.6);
});
