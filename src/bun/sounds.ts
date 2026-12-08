import { VIEWS_FOLDER } from "electrobun/main/paths";
import { join } from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { soundCommand } from "./sound-command";
import { validateSound } from "../shared/model";
/** Native playback avoids webview autoplay permissions on macOS and Windows. */
export class SoundPlayer {
  private process: ChildProcess | undefined;
  constructor(private onError: (message: string) => void) {}
  play(value: unknown): boolean {
    const sound = validateSound(value);
    this.stop();
    if (sound === "none") return true;
    const command = soundCommand(process.platform, join(VIEWS_FOLDER, "assets", "sounds", sound + ".wav"));
    if (!command) return false;
    try {
      const child = spawn(command.command, command.args, { stdio: "ignore", windowsHide: true,
        env: { ...process.env, ...command.env } });
      this.process = child;
      child.once("error", () => {
        if (this.process !== child) return;
        this.process = undefined;
        this.onError("音效播放失败，请重启应用后再试。");
      });
      child.once("exit", code => {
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
