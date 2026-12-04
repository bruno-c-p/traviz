export type VisitedBarModel = {
  readonly reachableWidth: number;
  readonly visitedOffset: number;
  readonly excluded: number;
};

function part(root: ParentNode, name: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-visited-bar="${name}"]`);
}

export function renderVisitedBar(root: ParentNode, model: VisitedBarModel) {
  part(root, "reachable")?.style.setProperty("width", `${model.reachableWidth}%`);
  part(root, "bar")?.style.setProperty("transform", `translateX(${model.visitedOffset}%)`);
  part(root, "excluded")?.toggleAttribute("hidden", model.excluded === 0);
}
