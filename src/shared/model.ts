export type ReminderKind = "stand" | "water" | "both";
export interface Settings { standEveryMin: number; waterEveryMin: number; sound: boolean }
export const DEFAULT_SETTINGS: Settings = { standEveryMin: 45, waterEveryMin: 60, sound: true };
export const REMINDER_DURATION_MS = 3000;
export interface DailyStats { date: string; total: number; stand: number; water: number }
export interface Snapshot {
  settings: Settings; running: boolean; standRemaining: number; waterRemaining: number;
  stats: DailyStats; error: string | null;
}
export interface ReminderSession {
  id: string; kind: ReminderKind; sound: boolean; isTest: boolean; expiresAt: number | null;
}
export function localDate(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function emptyStats(now = Date.now()): DailyStats {
  return { date: localDate(now), total: 0, stand: 0, water: 0 };
}
export function validateSettings(value: unknown): Settings {
  if (!value || typeof value !== "object") throw new Error("设置格式无效");
  const s = value as Record<string, unknown>;
  if (!Number.isInteger(s.standEveryMin) || Number(s.standEveryMin) < 5 || Number(s.standEveryMin) > 120)
    throw new Error("起身间隔需为 5–120 分钟的整数");
  if (!Number.isInteger(s.waterEveryMin) || Number(s.waterEveryMin) < 15 || Number(s.waterEveryMin) > 180)
    throw new Error("喝水间隔需为 15–180 分钟的整数");
  if (typeof s.sound !== "boolean") throw new Error("音效开关无效");
  return { standEveryMin: Number(s.standEveryMin), waterEveryMin: Number(s.waterEveryMin), sound: s.sound };
}
export function validateKind(kind: unknown): ReminderKind {
  if (kind !== "stand" && kind !== "water" && kind !== "both") throw new Error("提醒类型无效");
  return kind;
}
