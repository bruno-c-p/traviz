export const WEB_FONTS_STORAGE_KEY = "traviz-web-fonts";

export type FontsRoot = { readonly dataset: { [name: string]: string | undefined } };

type FontsStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

type FontsWindow = {
  readonly localStorage: FontsStorage;
  addEventListener(type: "load", listener: () => void, options: { once: boolean }): void;
};

export function useWebFontsAfterLoad(root: FontsRoot, page: FontsWindow, storageKey: string): void {
  const useWebFonts = () => {
    root.dataset.webFonts = "";

    try {
      page.localStorage.setItem(storageKey, "1");
    } catch {
      return;
    }
  };

  const hasFetchedFonts = () => {
    try {
      return page.localStorage.getItem(storageKey) !== null;
    } catch {
      return false;
    }
  };

  if (hasFetchedFonts()) useWebFonts();
  else page.addEventListener("load", useWebFonts, { once: true });
}

export const WEB_FONTS_AFTER_LOAD_SCRIPT = `(${useWebFontsAfterLoad.toString()})(document.documentElement,window,${JSON.stringify(WEB_FONTS_STORAGE_KEY)})`;
