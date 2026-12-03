import { VIEWS_FOLDER } from "electrobun/main/paths";
import { join } from "node:path";
import { validateSound } from "../shared/model";
/** Native playback supports WKWebView without autoplay permissions. */
export class SoundPlayer {
  private process: ReturnType<typeof Bun.spawn> | undefined;
  constructor(private onError: (message: string) => void) {}
  play(value: unknown): boolean {
    const sound = validateSound(value);
    this.stop();
    if (sound === "none") return true;
    if (process.platform !== "darwin") return false;
    try {
      const child = Bun.spawn(["/usr/bin/afplay", join(VIEWS_FOLDER, "assets", "sounds", sound + ".wav")], { stdout: "ignore", stderr: "ignore" });
      this.process = child;
      void child.exited.then(code => {
        if (this.process !== child) return;
        this.process = undefined;
        if (code !== 0) this.onError("音效播放失败，请重启应用后再试。");
      });
      return true;
    } catch { this.onError("音效播放失败，请重启应用后再试。"); return false; }
  }
  stop() {
    const child = this.process;
    this.process = undefined;
    try { child?.kill(); } catch { /* Playback may have finished. */ }
  }
}
