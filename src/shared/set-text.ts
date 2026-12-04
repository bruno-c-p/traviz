export function setText(element: Element | null, text: string) {
  if (element !== null && element.textContent !== text) element.textContent = text;
}
