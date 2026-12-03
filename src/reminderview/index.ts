import { Electroview } from "electrobun/view";
import type { ReminderRPC } from "../shared/rpc";
import type { ReminderSession } from "../shared/model";

let session: ReminderSession | null = null;
const rpc = Electroview.defineRPC<ReminderRPC>({ maxRequestTime: 10000,
  handlers: { messages: { started: value => { session = value; render(); } } } });
new Electroview({ rpc });
function render() {
  if (!session) return;
  const kind = session.kind;
  document.getElementById("badge")!.textContent = `${session.isTest ? "测试提醒 · " : ""}${kind === "stand" ? "起身走动" : kind === "water" ? "补充水分" : "起身 & 喝水"}${session.sound ? " · ♪ 音效开启" : " · 静音"}`;
  document.getElementById("copy")!.textContent = kind === "stand" ? "请站起来走动一会儿，伸展肩颈和腿部。" : kind === "water" ? "记得喝一口水，顺便离开座位活动一下。" : "请站起来走动，伸展肩颈，顺便喝一口水。";
  document.getElementById("count")!.textContent = String(session.expiresAt === null ? 3 : Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000)));
}
function dismiss() { if (session) void rpc.request.dismiss({ id: session.id }).catch(() => { /* Main process safety timeout still closes the window. */ }); }
document.getElementById("dismiss")!.addEventListener("click", dismiss);
document.addEventListener("keydown", event => { if (event.key === "Escape") { event.preventDefault(); dismiss(); } });
setInterval(render, 100);
void (async () => {
  session = await rpc.request.getReminder();
  render();
  if (session) await rpc.request.ready({ id: session.id });
  document.getElementById("dismiss")!.focus();
})().catch(error => console.error("Reminder bridge failed", error));
