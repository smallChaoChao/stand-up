import { Electroview } from "electrobun/view";
import type { ReminderRPC } from "../shared/rpc";
import type { ReminderSession } from "../shared/model";
import { backgroundImage, getBackground, validateBackground } from "../shared/backgrounds";

let session: ReminderSession | null = null;
let dismissed = false;
const rpc = Electroview.defineRPC<ReminderRPC>({ maxRequestTime: 10000,
  handlers: { messages: { started: value => { session = value; document.body.focus(); } } } });
new Electroview({ rpc });
function dismiss() {
  if (!session || dismissed) return;
  dismissed = true;
  void rpc.request.dismiss({ id: session.id }).catch(() => { dismissed = false; });
}
document.addEventListener("keydown", event => {
  event.preventDefault();
  if (!event.repeat && (event.code === "Space" || event.key === " " || event.key === "Spacebar")) dismiss();
});
document.addEventListener("mousedown", event => {
  event.preventDefault();
  dismiss();
}, true);
document.addEventListener("contextmenu", event => event.preventDefault());
async function loadImage(url: string, image: HTMLImageElement): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => finish(new Error("Image loading timed out")), 3500);
    const finish = (error?: Error) => {
      clearTimeout(timeout); image.onload = null; image.onerror = null;
      if (error) reject(error); else resolve();
    };
    image.onload = () => finish();
    image.onerror = () => finish(new Error("Image could not be loaded"));
    image.src = url;
    if (image.complete && image.naturalWidth > 0) finish();
  });
  if (typeof image.decode === "function") await image.decode();
}
void (async () => {
  session = await rpc.request.getReminder();
  if (!session) return;
  const background = validateBackground(session.reminder.background);
  const image = document.getElementById("background-image") as HTMLImageElement;
  image.alt = session.reminder.title;
  document.body.style.setProperty("--background-base", getBackground(background).base);
  await loadImage(backgroundImage(background), image);
  image.hidden = false; document.body.dataset.background = background;
  // WKWebView suspends animation frames while the native window is hidden.
  // Decoding the image is sufficient; ready must run before the host shows the window.
  await rpc.request.ready({ id: session.id });
  document.body.focus();
})().catch(error => {
  console.error("Reminder image failed", error);
  if (session) void rpc.request.loadFailed({ id: session.id }).catch(() => {});
});
