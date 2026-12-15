export type Route = `/${string}`;

export const homePath = (): Route => "/";
export const welcomePath = (): Route => "/welcome";
export const signInPath = (): Route => "/sign-in";
export const listPath = (): Route => "/list";
export const statsPath = (): Route => "/stats";
export const notFoundPath = (): Route => "/404";
export const globeFragmentPath = (): Route => "/fragments/globe";
export const listFragmentPath = (): Route => "/fragments/list";
export const statsFragmentPath = (): Route => "/fragments/stats";
export const accountMenuFragmentPath = (): Route => "/fragments/account-menu";
export const applyMarkChangePath = (): Route => "/api/marks/apply";
export const readMarksPath = (): Route => "/api/marks/read";
export const sharePath = (): Route => "/share";
const shareImagePath = (): Route => "/share/image";
export const createSharePath = (): Route => "/api/shares/create";
export const appVersionPath = (): Route => "/api/version";
const planTripPath = (): Route => "/plan-trip";

export const planTripLinkPath = (countryCode: string): Route =>
  `${planTripPath()}?country=${encodeURIComponent(countryCode)}` as Route;

export const LIST_CONTINENT_PARAM = "continent";
export const LIST_STATE_PARAM = "state";

export type ListLink = { readonly continent?: string | null; readonly states?: readonly string[] };

export const listLinkPath = ({ continent = null, states = [] }: ListLink): Route => {
  const pairs = [
    ...(continent === null ? [] : [[LIST_CONTINENT_PARAM, continent]]),
    ...states.map((state) => [LIST_STATE_PARAM, state]),
  ];

  const search = pairs
    .map(([name = "", value = ""]) => `${name}=${encodeURIComponent(value)}`)
    .join("&");

  return `${listPath()}${search === "" ? "" : `?${search}`}` as Route;
};

export const shareLinkPath = (shareId: string): Route =>
  `${sharePath()}?id=${encodeURIComponent(shareId)}` as Route;

export const shareImageLinkPath = (shareId: string, isDownload = false): Route =>
  `${shareImagePath()}?id=${encodeURIComponent(shareId)}${isDownload ? "&download=1" : ""}` as Route;

export type RouteAccess = "signedIn" | "signedOut" | "anyone" | "public";

export type RouteContent = "html" | "image" | "redirect";

export const ROUTES: readonly { path: Route; access: RouteAccess; content?: RouteContent }[] = [
  { path: homePath(), access: "signedIn" },
  { path: listPath(), access: "signedIn" },
  { path: statsPath(), access: "signedIn" },
  { path: globeFragmentPath(), access: "signedIn" },
  { path: listFragmentPath(), access: "signedIn" },
  { path: statsFragmentPath(), access: "signedIn" },
  { path: accountMenuFragmentPath(), access: "anyone" },
  { path: welcomePath(), access: "signedOut" },
  { path: signInPath(), access: "signedOut" },
  { path: applyMarkChangePath(), access: "anyone" },
  { path: readMarksPath(), access: "anyone" },
  { path: sharePath(), access: "public" },
  { path: shareImagePath(), access: "public", content: "image" },
  { path: createSharePath(), access: "anyone" },
  { path: appVersionPath(), access: "anyone" },
  { path: planTripPath(), access: "signedIn", content: "redirect" },
  { path: notFoundPath(), access: "anyone" },
];
