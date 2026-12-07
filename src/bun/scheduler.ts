import type { Settings } from "../shared/model";
interface Timer { due: number; paused: number; intervalMin: number; enabled: boolean }
/** Deadlines live in the main process; each reminder owns an independent timer. */
export class Scheduler {
  running = true;
  private timers = new Map<string, Timer>();
  private lastTick: number;
  constructor(settings: Settings, now = Date.now()) { this.lastTick = now; this.update(settings, now); }
  remaining(now = Date.now()): Record<string, number | null> {
    return Object.fromEntries([...this.timers].map(([id, t]) => [id, t.enabled
      ? Math.max(0, Math.ceil((this.running ? t.due - now : t.paused) / 1000)) : null]));
  }
  toggle(now = Date.now()) {
    for (const timer of this.timers.values()) {
      if (this.running) timer.paused = Math.max(0, timer.due - now);
      else timer.due = now + timer.paused;
    }
    this.running = !this.running;
    this.lastTick = now;
  }
  update(settings: Settings, now = Date.now()) {
    const ids = new Set(settings.reminders.map(r => r.id));
    for (const id of this.timers.keys()) if (!ids.has(id)) this.timers.delete(id);
    for (const r of settings.reminders) {
      let timer = this.timers.get(r.id);
      if (!timer || timer.intervalMin !== r.intervalMin || (!timer.enabled && r.enabled)) {
        timer = { due: now + r.intervalMin * 60000, paused: r.intervalMin * 60000, intervalMin: r.intervalMin, enabled: r.enabled };
        this.timers.set(r.id, timer);
      }
      timer.enabled = r.enabled;
    }
  }
  reset(id: string, now = Date.now()) {
    const timer = this.timers.get(id);
    if (!timer) throw new Error("提醒不存在");
    const interval = timer.intervalMin * 60000;
    timer.due = now + interval;
    timer.paused = interval;
  }
  tick(now = Date.now()): string[] | null {
    const gap = now - this.lastTick;
    this.lastTick = now;
    if (gap > 10000 || gap < 0) {
      for (const timer of this.timers.values()) {
        timer.due = now + timer.intervalMin * 60000;
        if (this.running) timer.paused = timer.intervalMin * 60000;
      }
      return null;
    }
    if (!this.running) return null;
    const due: string[] = [];
    for (const [id, timer] of this.timers) {
      if (timer.enabled && now >= timer.due) {
        due.push(id);
        timer.due = now + timer.intervalMin * 60000;
      }
    }
    return due.length ? due : null;
  }
}
