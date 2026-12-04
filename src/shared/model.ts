import { validateBackground, DEFAULT_BACKGROUND, BACKGROUND_OPTIONS } from "./backgrounds";
import type { BackgroundId } from "./backgrounds";

export const SOUND_OPTIONS = [
  { id: "bell", label: "轻铃" },
  { id: "ripple", label: "水滴" },
  { id: "dawn", label: "清晨" },
  { id: "wood", label: "木音" },
] as const;
export type SoundId = typeof SOUND_OPTIONS[number]["id"] | "none";
export interface ReminderDefinition {
  id: string;
  title: string;
  message: string;
  intervalMin: number;
  durationSec: number;
  enabled: boolean;
  sound: SoundId;
  background: BackgroundId;
}
export interface Settings { reminders: ReminderDefinition[] }
export const DEFAULT_SETTINGS: Settings = { reminders: [
  { id: "stand", title: "起立", message: "站起来，舒展一下身体。", intervalMin: 45, durationSec: 10, enabled: true, sound: "bell", background: DEFAULT_BACKGROUND },
  { id: "water", title: "喝水", message: "喝一口水，补充一点能量。", intervalMin: 60, durationSec: 10, enabled: true, sound: "ripple", background: DEFAULT_BACKGROUND },
] };
export function defaultSettings(): Settings { return structuredClone(DEFAULT_SETTINGS); }
export interface DailyStats { date: string; total: number; stand: number; water: number }
export interface Snapshot {
  settings: Settings;
  running: boolean;
  remaining: Record<string, number | null>;
  stats: DailyStats;
  error: string | null;
}
export interface ReminderSession {
  id: string;
  reminder: ReminderDefinition;
  isTest: boolean;
  expiresAt: number | null;
}
export function localDate(now = Date.now()): string {
  const d = new Date(now);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
export function emptyStats(now = Date.now()): DailyStats { return { date: localDate(now), total: 0, stand: 0, water: 0 }; }
export function validateSound(value: unknown): SoundId {
  if (value === "none" || SOUND_OPTIONS.some(option => option.id === value)) return value as SoundId;
  throw new Error("请选择有效的音效");
}
export function validateReminder(value: unknown): ReminderDefinition {
  if (!value || typeof value !== "object") throw new Error("提醒格式无效");
  const r = value as Record<string, unknown>;
  if (typeof r.id !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(r.id) || ["__proto__", "constructor", "prototype"].includes(r.id))
    throw new Error("提醒标识无效");
  if (typeof r.title !== "string" || !r.title.trim() || r.title.trim().length > 40) throw new Error("提醒名称需为 1–40 个字符");
  if (typeof r.message !== "string" || r.message.trim().length > 140) throw new Error("提醒内容不能超过 140 个字符");
  if (!Number.isInteger(r.intervalMin) || Number(r.intervalMin) < 1 || Number(r.intervalMin) > 1440)
    throw new Error("提醒间隔需为 1–1440 分钟的整数");
  if (!Number.isInteger(r.durationSec) || Number(r.durationSec) < 1 || Number(r.durationSec) > 300)
    throw new Error("提醒持续时间需为 1–300 秒的整数");
  if (typeof r.enabled !== "boolean") throw new Error("提醒开关无效");
  return { id: r.id, title: r.title.trim(), message: r.message.trim(), intervalMin: Number(r.intervalMin),
    durationSec: Number(r.durationSec), enabled: r.enabled, sound: validateSound(r.sound), background: validateBackground(r.background) };
}
export function validateSettings(value: unknown): Settings {
  if (!value || typeof value !== "object") throw new Error("设置格式无效");
  const items = (value as Record<string, unknown>).reminders;
  if (!Array.isArray(items) || items.length < 2 || items.length > 32) throw new Error("最多可添加 30 个自定义提醒");
  const reminders = items.map(validateReminder);
  if (new Set(reminders.map(r => r.id)).size !== reminders.length) throw new Error("提醒标识不能重复");
  if (!["stand", "water"].every(id => reminders.some(r => r.id === id))) throw new Error("默认提醒可关闭，不能删除");
  return { reminders };
}
/** Retired artwork must not silently reuse a new image with the same numeric ID. */
export function restoreSettings(value: unknown, retiredArtwork = false): Settings {
  if (!value || typeof value !== "object" || !Array.isArray((value as Settings).reminders)) return validateSettings(value);
  const reminders = (value as Settings).reminders.map(item => {
    if (!item || typeof item !== "object") return item;
    const missing = typeof item.background === "string" && !BACKGROUND_OPTIONS.some(option => option.id === item.background);
    return { ...item, background: retiredArtwork || missing ? DEFAULT_BACKGROUND : item.background };
  });
  return validateSettings({ reminders });
}
/** Migrate the original two-timer settings without changing the user's intervals or mute preference. */
export function migrateLegacySettings(value: unknown): Settings {
  if (!value || typeof value !== "object") throw new Error("旧设置格式无效");
  const s = value as Record<string, unknown>;
  if (!Number.isInteger(s.standEveryMin) || Number(s.standEveryMin) < 5 || Number(s.standEveryMin) > 120 ||
      !Number.isInteger(s.waterEveryMin) || Number(s.waterEveryMin) < 15 || Number(s.waterEveryMin) > 180 || typeof s.sound !== "boolean")
    throw new Error("旧设置格式无效");
  const settings = defaultSettings();
  settings.reminders[0]!.intervalMin = Number(s.standEveryMin);
  settings.reminders[1]!.intervalMin = Number(s.waterEveryMin);
  if (!s.sound) settings.reminders.forEach(r => { r.sound = "none"; });
  return settings;
}
