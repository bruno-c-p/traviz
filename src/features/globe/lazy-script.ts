function lazyScriptTemplate(root: ParentNode, name: string): HTMLTemplateElement | null {
  return root.querySelector<HTMLTemplateElement>(`template[data-lazy-script="${name}"]`);
}

declare global {
  interface Navigator {
    readonly connection?: { readonly saveData?: boolean };
  }
}

function prefersSavingData(): boolean {
  return navigator.connection?.saveData === true;
}

export function preloadLazyScript(root: ParentNode, name: string) {
  const source = lazyScriptTemplate(root, name)?.dataset.src;

  if (source === undefined || prefersSavingData()) return;

  const link = document.createElement("link");

  link.rel = "modulepreload";
  link.href = source;
  document.head.append(link);
}

export function activateLazyScript(root: ParentNode, name: string) {
  const template = lazyScriptTemplate(root, name);
  const source = template?.dataset.src;

  if (template === null || source === undefined) return;

  const script = document.createElement("script");

  script.type = "module";
  script.src = source;
  script.dataset.lazyScript = name;
  template.replaceWith(script);
}

export const GLOBE_ENGINE_SCRIPT_NAME = "globe-engine";

type LazyScript = EventTarget & { readonly dataset: DOMStringMap };

export function whenScriptRuns(script: LazyScript | null): Promise<boolean> {
  if (script === null || script.dataset.failed !== undefined) return Promise.resolve(false);

  return new Promise((resolve) => {
    script.addEventListener("load", () => resolve(true), { once: true });
    script.addEventListener("error", () => resolve(false), { once: true });
  });
}

export function whenLazyScriptRuns(root: ParentNode, name: string): Promise<boolean> {
  return whenScriptRuns(
    root.querySelector<HTMLScriptElement>(`script[data-lazy-script="${name}"]`),
  );
}
