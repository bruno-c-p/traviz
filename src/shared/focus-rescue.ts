type HideableControl = { readonly closest: (selector: string) => object | null };

type FocusScope<T> = { readonly contains: (control: T) => boolean };

type FocusTarget = { readonly focus: () => void };

export function moveFocusOffHiddenControl<T extends HideableControl>(
  scope: FocusScope<T>,
  focusedBeforeRender: T | null,
  fallback: FocusTarget | null | undefined,
): void {
  if (focusedBeforeRender === null || !scope.contains(focusedBeforeRender)) return;

  if (focusedBeforeRender.closest("[hidden]") === null) return;

  fallback?.focus();
}
