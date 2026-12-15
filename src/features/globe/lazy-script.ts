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

export function needsLazyScript(failedScripts: readonly boolean[]): boolean {
  return failedScripts.every((hasFailed) => hasFailed);
}

export function activateLazyScript(page: Document, name: string) {
  const scripts = [
    ...page.querySelectorAll<HTMLScriptElement>(`script[data-lazy-script="${name}"]`),
  ];

  if (!needsLazyScript(scripts.map((script) => script.dataset.failed !== undefined))) return;

  const source = lazyScriptTemplate(page, name)?.dataset.src ?? scripts[0]?.getAttribute("src");

  if (source === undefined || source === null) return;

  for (const failed of scripts) failed.remove();

  const script = page.createElement("script");

  script.type = "module";
  script.src = source;
  script.dataset.lazyScript = name;
  script.addEventListener(
    "error",
    () => {
      script.dataset.failed = "";
    },
    { once: true },
  );
  page.head.append(script);
}

export const GLOBE_ENGINE_SCRIPT_NAME = "globe-engine";

export function whenLazyScriptRuns(root: ParentNode, name: string): Promise<boolean> {
  const script = root.querySelector<HTMLScriptElement>(`script[data-lazy-script="${name}"]`);

  if (script === null || script.dataset.failed !== undefined) return Promise.resolve(false);

  return new Promise((resolve) => {
    script.addEventListener("load", () => resolve(true), { once: true });
    script.addEventListener("error", () => resolve(false), { once: true });
  });
}
