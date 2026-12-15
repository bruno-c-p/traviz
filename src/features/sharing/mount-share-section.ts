import type { MarksStore } from "@/features/marks";
import {
  SHARE_PROBLEM_TEXT,
  createLinkLabel,
  createShareSection,
} from "@/features/sharing/share-section";
import type { ShareSectionView } from "@/features/sharing/share-section";
import { decodeShareCreateResult, encodeShareRequest } from "@/features/sharing/share-wire";
import type { ShareCreateResult } from "@/features/sharing/share-wire";
import { createSharePath, shareImageLinkPath, shareLinkPath } from "@/paths";

const COPIED_MS = 2000;

type ShareElements = {
  readonly createButton: HTMLButtonElement;
  readonly createLabel: HTMLElement;
  readonly result: HTMLElement;
  readonly urlField: HTMLInputElement;
  readonly copyButton: HTMLButtonElement;
  readonly copyLabel: HTMLElement;
  readonly openLink: HTMLAnchorElement;
  readonly downloadLink: HTMLAnchorElement;
  readonly problem: HTMLElement;
};

function find<T extends Element>(
  section: HTMLElement,
  selector: string,
  kind: { new (): T; prototype: T },
): T {
  const element = section.querySelector(selector);

  if (!(element instanceof kind)) throw new Error(`The share section has no ${selector}.`);

  return element;
}

function findShareElements(section: HTMLElement): ShareElements {
  return {
    createButton: find(section, "[data-share-create]", HTMLButtonElement),
    createLabel: find(section, "[data-share-create-label]", HTMLElement),
    result: find(section, "[data-share-result]", HTMLElement),
    urlField: find(section, "[data-share-url]", HTMLInputElement),
    copyButton: find(section, "[data-share-copy]", HTMLButtonElement),
    copyLabel: find(section, "[data-share-copy-label]", HTMLElement),
    openLink: find(section, "[data-share-open]", HTMLAnchorElement),
    downloadLink: find(section, "[data-share-download]", HTMLAnchorElement),
    problem: find(section, "[data-share-problem]", HTMLElement),
  };
}

async function requestShare(ownerId: string | null): Promise<ShareCreateResult> {
  if (ownerId === null) return { ok: false, reason: "signed-out" };

  const response = await fetch(createSharePath(), {
    method: "POST",
    body: new URLSearchParams(encodeShareRequest(ownerId)),
    credentials: "same-origin",
  });

  return decodeShareCreateResult(await response.text());
}

function isSaving(store: MarksStore): boolean {
  const { saving } = store.getState();

  return saving === "all" || saving.length > 0;
}

function showLink(elements: ShareElements, shareId: string) {
  if (elements.urlField.dataset.shareId === shareId) return;

  const url = new URL(shareLinkPath(shareId), window.location.origin).href;

  elements.urlField.dataset.shareId = shareId;
  elements.urlField.value = url;
  elements.openLink.href = url;
  elements.downloadLink.href = shareImageLinkPath(shareId, true);
}

function showView(elements: ShareElements, view: ShareSectionView) {
  elements.createButton.setAttribute("aria-disabled", String(view.isCreating));
  elements.createLabel.textContent = createLinkLabel(view);
  elements.problem.hidden = view.problem === null;
  elements.problem.textContent = view.problem === null ? "" : SHARE_PROBLEM_TEXT[view.problem];
  elements.result.hidden = view.shareId === null;

  if (view.shareId !== null) showLink(elements, view.shareId);
}

function bindCopy({ copyButton, copyLabel, urlField }: ShareElements) {
  const copyText = copyLabel.textContent;
  let copiedTimer: number | undefined;

  const showCopied = () => {
    copyLabel.textContent = "Copiado";
    window.clearTimeout(copiedTimer);
    copiedTimer = window.setTimeout(() => {
      copyLabel.textContent = copyText;
    }, COPIED_MS);
  };

  const selectForManualCopy = () => {
    urlField.focus();
    urlField.select();
  };

  urlField.addEventListener("focus", () => urlField.select());
  copyButton.addEventListener("click", () => {
    navigator.clipboard.writeText(urlField.value).then(showCopied, selectForManualCopy);
  });
}

export function mountShareSection(section: HTMLElement, store: MarksStore) {
  let elements: ShareElements;

  try {
    elements = findShareElements(section);
  } catch {
    return () => {};
  }

  const shareSection = createShareSection({
    isSaving: () => isSaving(store),
    create: () => requestShare(store.getState().ownerId),
    show: (view) => showView(elements, view),
  });

  elements.createButton.addEventListener("click", () => void shareSection.createLink());
  bindCopy(elements);

  return shareSection.forgetProblem;
}
