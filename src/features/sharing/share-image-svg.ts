import "server-only";
import { geoOrthographic, geoPath } from "d3-geo";
import { COUNTRY_TOPOLOGY, GLOBE_PALETTES, unpackTopology } from "@/features/globe/server";
import { COUNTRY_STATES, STATE_LABELS } from "@/features/marks/core";
import type { Marks } from "@/features/marks/core";
import { SHARE_FONT_FAMILY } from "@/features/sharing/share-fonts.generated";
import { shareCenter, shareCounts, shareDateText } from "@/features/sharing/share-model";

export const SHARE_IMAGE_WIDTH = 1200;
export const SHARE_IMAGE_HEIGHT = 630;

const PALETTE = GLOBE_PALETTES.light;
const CANVAS = PALETTE.space;
const INK = PALETTE.selected;
const MUTE = PALETTE.label;
const LEFT = 80;
const GLOBE = { x: 870, y: 315, radius: 282 };

const outlines = unpackTopology(COUNTRY_TOPOLOGY);

function escapeText(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function text(content: string, x: number, y: number, size: number, weight: number, fill: string) {
  return `<text x="${x}" y="${y}" font-family="${SHARE_FONT_FAMILY}" font-size="${size}" font-weight="${weight}" fill="${fill}">${content}</text>`;
}

function boldSpan(content: string): string {
  return `<tspan dx="8" font-weight="700">${escapeText(content)}</tspan>`;
}

function globeSvg(marks: Marks): string {
  const [longitude, latitude] = shareCenter(marks);

  const projection = geoOrthographic()
    .rotate([-longitude, -latitude])
    .translate([GLOBE.x, GLOBE.y])
    .scale(GLOBE.radius)
    .clipAngle(90);

  const toPathData = geoPath(projection).digits(1);
  const sphere = toPathData({ type: "Sphere" }) ?? "";

  const countries = outlines.flatMap((outline) => {
    const outlineData = toPathData({ type: "MultiPolygon", coordinates: outline.polygons });

    if (outlineData === null || outlineData === "") return [];

    const state = outline.code === null ? undefined : marks[outline.code];

    return [`<path d="${outlineData}" fill="${PALETTE.states[state ?? "unmarked"]}"/>`];
  });

  return [
    `<path d="${sphere}" fill="${PALETTE.water}"/>`,
    `<g stroke="${PALETTE.border}" stroke-width="0.8" stroke-linejoin="round">${countries.join("")}</g>`,
  ].join("");
}

function tallySvg(marks: Marks): string {
  const counts = shareCounts(marks);

  return COUNTRY_STATES.map((state, index) => {
    const y = 430 + index * 44;

    return [
      `<rect x="${LEFT}" y="${y - 20}" width="22" height="22" rx="5" fill="${PALETTE.states[state]}"/>`,
      text(
        `${escapeText(STATE_LABELS[state])}${boldSpan(String(counts[state]))}`,
        LEFT + 36,
        y,
        26,
        400,
        INK,
      ),
    ].join("");
  }).join("");
}

export function shareImageSvg(share: {
  readonly marks: Marks;
  readonly createdAt: string;
}): string {
  const visited = shareCounts(share.marks).visited;
  const dateText = shareDateText(share.createdAt);

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_IMAGE_WIDTH}" height="${SHARE_IMAGE_HEIGHT}" viewBox="0 0 ${SHARE_IMAGE_WIDTH} ${SHARE_IMAGE_HEIGHT}">`,
    `<rect width="${SHARE_IMAGE_WIDTH}" height="${SHARE_IMAGE_HEIGHT}" fill="${CANVAS}"/>`,
    globeSvg(share.marks),
    `<circle cx="${LEFT + 11}" cy="88" r="11" fill="${PALETTE.states.visited}"/>`,
    text("Traviz", LEFT + 32, 98, 30, 700, INK),
    text(String(visited), LEFT - 6, 300, 168, 700, INK),
    text(visited === 1 ? "país visitado" : "países visitados", LEFT, 360, 44, 700, INK),
    tallySvg(share.marks),
    dateText === ""
      ? ""
      : text(escapeText(`Compartilhado em ${dateText}`), LEFT, 572, 22, 400, MUTE),
    "</svg>",
  ].join("");
}
