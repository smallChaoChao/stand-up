import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { defaultSettings, emptyStats, localDate, validateSettings, migrateLegacySettings, restoreSettings } from "../shared/model";
import type { Settings, DailyStats } from "../shared/model";

interface DiskState { version: number; settings: unknown; stats: DailyStats }
export class Store {
  settings: Settings = defaultSettings();
  stats: DailyStats = emptyStats();
  error: string | null = null;
  readonly path: string;
  constructor(directory: string) {
    this.path = join(directory, "state.json");
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (!existsSync(this.path)) return;
    try {
      const data: DiskState = JSON.parse(readFileSync(this.path, "utf8"));
      if (![1, 2, 3].includes(data.version)) throw new Error("不支持的配置版本");
      this.settings = data.version === 1 ? migrateLegacySettings(data.settings) : restoreSettings(data.settings, data.version === 2);
      const s = data.stats;
      if (s && s.date === localDate() && [s.total, s.stand, s.water].every(v => Number.isSafeInteger(v) && v >= 0))
        this.stats = { date: s.date, total: s.total, stand: s.stand, water: s.water };
    } catch {
      this.settings = defaultSettings();
      this.stats = emptyStats();
      this.error = "本地配置无法读取，已使用默认设置；原文件在保存前不会覆盖。";
    }
  }
  private persist(settings = this.settings, stats = this.stats) {
    const temp = `${this.path}.tmp`;
    writeFileSync(temp, JSON.stringify({ version: 3, settings, stats }, null, 2) + "\n", { mode: 0o600 });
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
  record(id: string) {
    this.rollover();
    this.stats.total++;
    if (id === "stand") this.stats.stand++;
    if (id === "water") this.stats.water++;
    this.persistStats();
  }
  private persistStats() {
    // Preserve a malformed original until the user deliberately saves settings.
    if (this.error) return;
    try { this.persist(); } catch { this.error = "今日记录保存失败，请检查磁盘权限或空间。"; }
  }
}
