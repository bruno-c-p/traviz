declare global {
  interface Navigator {
    readonly connection?: { readonly saveData?: boolean };
  }
}

const INTENT_EVENTS = ["pointerover", "focusin"] as const;

export function onIntent(
  root: EventTarget,
  selector: string,
  react: (target: HTMLElement) => void,
) {
  for (const intent of INTENT_EVENTS) {
    root.addEventListener(intent, (event) => {
      const target =
        event.target instanceof Element ? event.target.closest<HTMLElement>(selector) : null;

      if (target !== null) react(target);
    });
  }
}

export function prefersSavingData(): boolean {
  return navigator.connection?.saveData === true;
}

export function createPrefetcher(addLink: (url: string) => void, savesData: () => boolean) {
  const requested = new Set<string>();

  return (url: string) => {
    if (requested.has(url) || savesData()) return;

    requested.add(url);
    addLink(url);
  };
}

function addScriptPrefetchLink(url: string) {
  const link = document.createElement("link");

  link.rel = "prefetch";
  link.as = "script";
  link.crossOrigin = "anonymous";
  link.href = url;
  document.head.append(link);
}

export const prefetchScript = createPrefetcher(addScriptPrefetchLink, prefersSavingData);
