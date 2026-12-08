export function soundCommand(platform: string, file: string): { command: string; args: string[]; env?: Record<string, string> } | null {
  if (platform === "darwin") return { command: "/usr/bin/afplay", args: [file] };
  if (platform === "win32") return {
    command: "powershell.exe",
    args: ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference='Stop'; $player=New-Object System.Media.SoundPlayer; $player.SoundLocation=$env:STANDUP_SOUND_PATH; $player.Load(); $player.PlaySync()"],
    env: { STANDUP_SOUND_PATH: file },
  };
  return null;
}
