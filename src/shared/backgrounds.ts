import catalog from "./background-catalog.generated.json";
export interface BackgroundOption {
  id: string;
  label: string;
  file: string;
  base: string;
  poem: string;
}
export const BACKGROUND_OPTIONS: readonly BackgroundOption[] = catalog;
export type BackgroundId = string;
export const DEFAULT_BACKGROUND: BackgroundId =
  BACKGROUND_OPTIONS.find((option) => option.id === "9")?.id ??
  BACKGROUND_OPTIONS[0]!.id;
export function validateBackground(value: unknown): BackgroundId {
  if (value === undefined || value === "classic") return DEFAULT_BACKGROUND;
  if (
    typeof value === "string" &&
    BACKGROUND_OPTIONS.some((option) => option.id === value)
  )
    return value;
  throw new Error("请选择有效的提醒图片");
}
export function getBackground(value: BackgroundId): BackgroundOption {
  return (
    BACKGROUND_OPTIONS.find((option) => option.id === value) ??
    BACKGROUND_OPTIONS.find((option) => option.id === DEFAULT_BACKGROUND)!
  );
}
export function backgroundImage(
  value: BackgroundId,
  _preview = false,
  base = typeof location === "undefined" ? "" : location.href,
): string {
  // views:// uses the host as a resource directory; a ../ URL would retain the wrong host.
  const prefix = base.startsWith("views:")
    ? "views://assets/backgrounds/"
    : "../assets/backgrounds/";
  return prefix + encodeURIComponent(getBackground(value).file);
}
