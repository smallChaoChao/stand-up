export const BACKGROUND_OPTIONS = [
  { id: "1", label: "米白", file: "1.png", base: "#f3eee6" },
  { id: "2", label: "极简黑", file: "2.png", base: "#181818" },
  { id: "3", label: "鼠尾草", file: "3.png", base: "#d0d8c3" },
  { id: "4", label: "朱红", file: "4.png", base: "#b53b29" },
  { id: "5", label: "雾蓝", file: "5.png", base: "#dbe5ef" },
  { id: "6", label: "书页", file: "6.png", base: "#faf7f0" },
  { id: "7", label: "荧光", file: "7.png", base: "#080808" },
  { id: "8", label: "深海", file: "8.png", base: "#03152f" },
  { id: "9", label: "点阵", file: "9.png", base: "#0e0e0d" },
  { id: "10", label: "极简白", file: "10.png", base: "#fafbfc" },
  { id: "11", label: "琥珀", file: "11.png", base: "#151514" },
  { id: "12", label: "深空", file: "12.png", base: "#172234" },
] as const;
export type BackgroundId = typeof BACKGROUND_OPTIONS[number]["id"];
export function validateBackground(value: unknown): BackgroundId {
  // Older settings used a classic overlay, which is now replaced by the first image.
  if (value === undefined || value === "classic") return "1";
  if (BACKGROUND_OPTIONS.some(option => option.id === value)) return value as BackgroundId;
  throw new Error("请选择有效的提醒图片");
}
export function getBackground(value: BackgroundId) {
  return BACKGROUND_OPTIONS.find(option => option.id === value) ?? BACKGROUND_OPTIONS[0];
}
export function backgroundImage(value: BackgroundId, preview = false): string {
  // Same-host relative URLs work in WKWebView's views:// scheme and HTTP previews.
  return "backgrounds/" + value + (preview ? ".jpg" : ".png");
}
