export type EscapePress = {
  readonly key: string;
  readonly wasHandled: boolean;
  readonly isInsideModal: boolean;
};

export function escapeClearsSelection(
  press: EscapePress,
  isGlobeShown: boolean,
  hasSelection: boolean,
): boolean {
  return (
    press.key === "Escape" &&
    !press.wasHandled &&
    !press.isInsideModal &&
    isGlobeShown &&
    hasSelection
  );
}
