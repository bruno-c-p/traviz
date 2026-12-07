import { COUNTRIES_BY_CODE } from "@/features/countries";

const REGIONAL_INDICATOR_A = 0x1f1e6;
const REGIONAL_INDICATOR_COUNT = 26;
const ROTA_NEW_TRIP_PATH = "/viagens/nova";
const ROTA_COUNTRY_PARAM = "pais";

const REGIONAL_INDICATOR_UTF16_LENGTH = 2;
const FLAG_LETTER_POSITIONS = [0, REGIONAL_INDICATOR_UTF16_LENGTH];

export function alpha2FromFlag(flag: string): string | null {
  if (flag.length !== REGIONAL_INDICATOR_UTF16_LENGTH * FLAG_LETTER_POSITIONS.length) return null;

  const letters = FLAG_LETTER_POSITIONS.map((position) => {
    const offset = (flag.codePointAt(position) ?? 0) - REGIONAL_INDICATOR_A;

    return offset >= 0 && offset < REGIONAL_INDICATOR_COUNT
      ? String.fromCodePoint(65 + offset)
      : null;
  });

  if (letters.includes(null)) return null;

  return letters.join("");
}

function rotaNewTripUrl(rotaUrl: string): URL {
  const url = new URL(rotaUrl);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}${ROTA_NEW_TRIP_PATH}`;
  url.search = "";
  url.hash = "";

  return url;
}

export function planTripUrl(rotaUrl: string, countryCode: string): string | null {
  const country = COUNTRIES_BY_CODE.get(countryCode);

  if (country === undefined || !URL.canParse(rotaUrl)) return null;

  const url = rotaNewTripUrl(rotaUrl);
  const alpha2 = alpha2FromFlag(country.flag);

  if (alpha2 !== null) url.searchParams.set(ROTA_COUNTRY_PARAM, alpha2);

  return url.href;
}
