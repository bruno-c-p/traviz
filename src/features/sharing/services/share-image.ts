import "server-only";
import { Resvg } from "@resvg/resvg-js";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SHARE_FONT_FAMILY, SHARE_FONTS } from "@/features/sharing/share-fonts.generated";

let fontFiles: string[] | null = null;

function shareFontFiles(): string[] {
  if (fontFiles !== null) return fontFiles;

  const directory = mkdtempSync(join(tmpdir(), "traviz-share-fonts-"));

  fontFiles = SHARE_FONTS.map(({ weight, base64 }) => {
    const filePath = join(directory, `instrument-sans-${weight}.ttf`);

    writeFileSync(filePath, Buffer.from(base64, "base64"));

    return filePath;
  });

  return fontFiles;
}

export function renderSharePng(svg: string): Uint8Array {
  return new Resvg(svg, {
    font: {
      fontFiles: shareFontFiles(),
      loadSystemFonts: false,
      defaultFontFamily: SHARE_FONT_FAMILY,
    },
  })
    .render()
    .asPng();
}
