import type { ShareCreateResult, ShareFailure } from "@/features/sharing/share-wire";

export type ShareSectionProblem = ShareFailure | "saving";

export type ShareSectionView = {
  readonly isCreating: boolean;
  readonly shareId: string | null;
  readonly problem: ShareSectionProblem | null;
};

export type ShareSectionDependencies = {
  readonly isSaving: () => boolean;
  readonly create: () => Promise<ShareCreateResult>;
  readonly show: (view: ShareSectionView) => void;
};

export const CREATE_LINK_LABEL = "Criar link";

export const CREATING_LINK_LABEL = "Criando link…";

export const CREATE_NEW_LINK_LABEL = "Criar um novo link";

export const SHARE_PROBLEM_TEXT: Record<ShareSectionProblem, string> = {
  saving: "Suas marcações ainda estão sendo salvas. Tente de novo em instantes.",
  "signed-out": "Entre de novo para compartilhar seu mapa.",
  "other-account": "A conta mudou. Recarregue a página e tente de novo.",
  rejected: "Não foi possível criar o link. Tente de novo.",
  unavailable: "Não foi possível criar o link. Tente de novo.",
};

export function createLinkLabel(view: ShareSectionView): string {
  if (view.isCreating) return CREATING_LINK_LABEL;

  return view.shareId === null ? CREATE_LINK_LABEL : CREATE_NEW_LINK_LABEL;
}

export function createShareSection({ isSaving, create, show }: ShareSectionDependencies) {
  let view: ShareSectionView = { isCreating: false, shareId: null, problem: null };

  const update = (next: ShareSectionView) => {
    view = next;
    show(view);
  };

  return {
    view: () => view,
    createLink: async () => {
      if (view.isCreating) return;

      if (isSaving()) {
        update({ ...view, problem: "saving" });

        return;
      }

      update({ ...view, isCreating: true, problem: null });

      let result: ShareCreateResult;

      try {
        result = await create();
      } catch {
        result = { ok: false, reason: "unavailable" };
      }

      update(
        result.ok
          ? { isCreating: false, shareId: result.shareId, problem: null }
          : { ...view, isCreating: false, problem: result.reason },
      );
    },
    forgetProblem: () => {
      if (view.problem !== null) update({ ...view, problem: null });
    },
  };
}
