import { describe, test, expect } from "bun:test";
import { soundCommand } from "../src/bun/sound-command";

describe("native sound commands", () => {
  test("macOS plays the bundled WAV directly", () => {
    expect(soundCommand("darwin", "/app/views/assets/sounds/chime.wav")).toEqual({
      command: "/usr/bin/afplay", args: ["/app/views/assets/sounds/chime.wav"],
    });
  });
  test("Windows plays the bundled WAV without a console window or shell interpolation", () => {
    const command = soundCommand("win32", "C:\\Users\\me\\App Data\\StandUp\\views\\assets\\sounds\\chime.wav")!;
    expect(command.command).toBe("powershell.exe");
    expect(command.env).toEqual({ STANDUP_SOUND_PATH: "C:\\Users\\me\\App Data\\StandUp\\views\\assets\\sounds\\chime.wav" });
    expect(command.args).toEqual(["-NoLogo", "-NoProfile", "-NonInteractive", "-Command",
      "$ErrorActionPreference='Stop'; $player=New-Object System.Media.SoundPlayer; $player.SoundLocation=$env:STANDUP_SOUND_PATH; $player.Load(); $player.PlaySync()"]);
    expect(command.args.join(" ")).not.toContain("\\Users\\me");
  });
  test("other platforms report no native player instead of guessing", () => {
    expect(soundCommand("linux", "/app/views/assets/sounds/chime.wav")).toBeNull();
    expect(soundCommand("freebsd", "/app/views/assets/sounds/chime.wav")).toBeNull();
  });
});
