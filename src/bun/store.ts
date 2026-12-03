import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_SETTINGS, emptyStats, localDate, validateSettings } from "../shared/model";
import type { Settings, DailyStats, ReminderKind } from "../shared/model";

interface DiskState { version: 1; settings: Settings; stats: DailyStats }
export class Store {
  settings: Settings = { ...DEFAULT_SETTINGS };
  stats: DailyStats = emptyStats();
  error: string | null = null;
  readonly path: string;
  constructor(directory: string) {
    this.path = join(directory, "state.json");
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (!existsSync(this.path)) return;
    try {
      const data: DiskState = JSON.parse(readFileSync(this.path, "utf8"));
      if (data.version !== 1) throw new Error("不支持的配置版本");
      this.settings = validateSettings(data.settings);
      const s = data.stats;
      if (s && s.date === localDate() && [s.total, s.stand, s.water].every(v => Number.isSafeInteger(v) && v >= 0))
        this.stats = { date: s.date, total: s.total, stand: s.stand, water: s.water };
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
      this.stats = emptyStats();
      this.error = "本地配置无法读取，已使用默认设置；原文件在保存前不会覆盖。";
    }
  }
  private persist(settings = this.settings, stats = this.stats) {
    const temp = `${this.path}.tmp`;
    writeFileSync(temp, JSON.stringify({ version: 1, settings, stats }, null, 2) + "\n", { mode: 0o600 });
    chmodSync(temp, 0o600);
    renameSync(temp, this.path);
  }
  saveSettings(input: unknown) {
    const settings = validateSettings(input);
    // Commit memory only once the atomic rename succeeds.
    this.persist(settings);
    this.settings = settings;
    this.error = null;
  }
  rollover(now = Date.now()) {
    if (this.stats.date === localDate(now)) return;
    this.stats = emptyStats(now);
    this.persistStats();
  }
  record(kind: ReminderKind) {
    this.rollover();
    this.stats.total++;
    if (kind !== "water") this.stats.stand++;
    if (kind !== "stand") this.stats.water++;
    this.persistStats();
  }
  private persistStats() {
    // Preserve a malformed original until the user deliberately saves settings.
    if (this.error) return;
    try { this.persist(); } catch { this.error = "今日记录保存失败，请检查磁盘权限或空间。"; }
  }
}
