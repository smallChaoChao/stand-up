import type { Settings, ReminderKind } from "../shared/model";

/** Main-process wall-clock deadlines; UI timers never own reminder scheduling. */
export class Scheduler {
  running = true;
  private settings: Settings;
  private standDue: number;
  private waterDue: number;
  private standPaused = 0;
  private waterPaused = 0;
  private lastTick: number;
  constructor(settings: Settings, now = Date.now()) {
    this.settings = { ...settings };
    this.standDue = now + settings.standEveryMin * 60000;
    this.waterDue = now + settings.waterEveryMin * 60000;
    this.lastTick = now;
  }
  remaining(now = Date.now()) {
    return {
      standRemaining: Math.max(0, Math.ceil((this.running ? this.standDue - now : this.standPaused) / 1000)),
      waterRemaining: Math.max(0, Math.ceil((this.running ? this.waterDue - now : this.waterPaused) / 1000)),
    };
  }
  toggle(now = Date.now()) {
    if (this.running) {
      this.standPaused = Math.max(0, this.standDue - now);
      this.waterPaused = Math.max(0, this.waterDue - now);
    } else {
      this.standDue = now + this.standPaused;
      this.waterDue = now + this.waterPaused;
    }
    this.running = !this.running;
    this.lastTick = now;
  }
  update(settings: Settings, now = Date.now()) {
    if (settings.standEveryMin !== this.settings.standEveryMin) {
      this.standDue = now + settings.standEveryMin * 60000;
      this.standPaused = settings.standEveryMin * 60000;
    }
    if (settings.waterEveryMin !== this.settings.waterEveryMin) {
      this.waterDue = now + settings.waterEveryMin * 60000;
      this.waterPaused = settings.waterEveryMin * 60000;
    }
    this.settings = { ...settings };
  }
  tick(now = Date.now()): ReminderKind | null {
    const gap = now - this.lastTick;
    this.lastTick = now;
    if (!this.running) return null;
    // A suspended app / clock jump starts fresh cycles, never a catch-up storm.
    if (gap > 10000 || gap < 0) {
      this.standDue = now + this.settings.standEveryMin * 60000;
      this.waterDue = now + this.settings.waterEveryMin * 60000;
      return null;
    }
    const stand = now >= this.standDue;
    const water = now >= this.waterDue;
    if (stand) this.standDue = now + this.settings.standEveryMin * 60000;
    if (water) this.waterDue = now + this.settings.waterEveryMin * 60000;
    return stand && water ? "both" : stand ? "stand" : water ? "water" : null;
  }
}
