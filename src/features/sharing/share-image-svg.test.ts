import { describe, expect, test } from "bun:test";
import { GLOBE_PALETTES } from "@/features/globe/server";
import { renderSharePng } from "@/features/sharing/services/share-image";
import {
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
  shareImageSvg,
} from "@/features/sharing/share-image-svg";

const share = {
  marks: { FRA: "visited", ESP: "visited", JPN: "want", RUS: "not_interested" },
  createdAt: "2026-03-04T05:06:07.000Z",
} as const;

function fillCount(svg: string, fill: string): number {
  return svg.split(`fill="${fill}"`).length - 1;
}

describe("the share image", () => {
  const svg = shareImageSvg(share);

  test("is a 1200 by 630 card", () => {
    expect(svg).toStartWith(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_IMAGE_WIDTH}" height="${SHARE_IMAGE_HEIGHT}"`,
    );
    expect([SHARE_IMAGE_WIDTH, SHARE_IMAGE_HEIGHT]).toEqual([1200, 630]);
  });

  test("names the visited count, every state's count and the date", () => {
    expect(svg).toContain(">2</text>");
    expect(svg).toContain(">países visitados</text>");
    expect(svg).toContain(`Visitado<tspan dx="8" font-weight="700">2</tspan>`);
    expect(svg).toContain(`Quero ir<tspan dx="8" font-weight="700">1</tspan>`);
    expect(svg).toContain(`Sem interesse<tspan dx="8" font-weight="700">1</tspan>`);
    expect(svg).toContain("Compartilhado em 4 de março de 2026");
  });

  test("paints the facing marked countries in their state's colour", () => {
    expect(fillCount(svg, GLOBE_PALETTES.light.states.visited)).toBe(2 + 2);
    expect(fillCount(svg, GLOBE_PALETTES.light.states.not_interested)).toBe(1 + 1);
  });

  test("says country for a single visit", () => {
    expect(shareImageSvg({ marks: { FRA: "visited" }, createdAt: "" })).toContain(
      ">país visitado</text>",
    );
  });

  test("rasterizes to a PNG of the same size", () => {
    const png = Buffer.from(renderSharePng(svg));

    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });
});
