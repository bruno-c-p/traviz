import { iconClass } from "@/shared/icons/icons";

const CHIP_CLASS =
  "flex min-h-8 shrink-0 items-center gap-2 rounded-full border px-3 text-sm pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2";

const FILTER_CLASS =
  "flex min-h-8 shrink-0 items-center gap-2 rounded-full border px-3 text-sm pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2";

const SIDEBAR_ITEM_CLASS =
  "flex flex-col gap-2 rounded-md px-3 py-2 text-left pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink";

export function chipClass(isActive: boolean): string {
  return `${CHIP_CLASS} ${isActive ? "border-ink bg-ink text-canvas" : "border-line bg-canvas text-ink/80 hover:text-ink"}`;
}

export function filterClass(isActive: boolean): string {
  return `${FILTER_CLASS} ${isActive ? "border-ink bg-ink text-canvas" : "border-line bg-canvas text-ink/80 hover:bg-ink/10 hover:text-ink"}`;
}

export function countClass(isActive: boolean): string {
  return `text-xs tabular-nums ${isActive ? "text-canvas/60" : "text-ink/60"}`;
}

export function sidebarItemClass(isActive: boolean): string {
  return `${SIDEBAR_ITEM_CLASS} ${isActive ? "bg-ink/10" : "hover:bg-ink/5"}`;
}

export function sidebarLabelClass(isActive: boolean): string {
  return `text-sm text-ink ${isActive ? "font-semibold" : "font-normal"}`;
}

export const PROBLEM_STATUS_CLASS = "-my-1 flex min-w-0 items-center gap-1 text-xs text-ink";

export const PROBLEM_TEXT_CLASS = "min-w-0 truncate";

export const DISMISS_BUTTON_CLASS =
  "pressable flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink";

export const DISMISS_ICON_CLASS = iconClass("cross-2", "size-3");

export const ROW_HEIGHT = 48;

export const SERVER_ROW_COUNT = 12;

export function barTransform(visited: number, total: number): string {
  return `translateX(${(total > 0 ? (visited / total) * 100 : 0) - 100}%)`;
}
