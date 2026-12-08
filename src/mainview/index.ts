import { Electroview } from "electrobun/view";
import type { ConsoleRPC } from "../shared/rpc";
import {
  defaultSettings,
  emptyStats,
  SOUND_OPTIONS,
  validateReminder,
  validateSettings,
} from "../shared/model";
import type { Snapshot, ReminderDefinition, SoundId } from "../shared/model";
import { reminderIcon } from "./icons";
import {
  BACKGROUND_OPTIONS,
  backgroundImage,
  validateBackground,
  DEFAULT_BACKGROUND,
  getBackground,
} from "../shared/backgrounds";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
let state: Snapshot = {
  settings: defaultSettings(),
  running: true,
  remaining: { stand: 2700, water: 3600 },
  stats: emptyStats(),
  error: null,
};
let editing: ReminderDefinition | null = null;
let creating = false;
let busy = false;
let loaded = false;
let settingsFingerprint = "";
let returnFocus: HTMLElement | null = null;
let previewIndex = -1;
let previewReturnFocus: HTMLElement | null = null;
const dialog = el<HTMLDialogElement>("reminder-dialog");
const previewDialog = el<HTMLDialogElement>("image-preview");
const rpc = Electroview.defineRPC<ConsoleRPC>({
  maxRequestTime: 10000,
  handlers: {
    messages: {
      stateChanged: (next) => {
        state = next;
        render();
      },
    },
  },
});
new Electroview({ rpc });

function showError(message: string | null, inDialog = false) {
  const banner = el(inDialog ? "dialog-error" : "error-banner");
  banner.hidden = !message;
  banner.textContent = message || "";
}
function formatTime(seconds: number) {
  return (
    String(Math.floor(seconds / 60)).padStart(2, "0") +
    ":" +
    String(seconds % 60).padStart(2, "0")
  );
}
function makeButton(text: string, className: string, click: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.className = className;
  button.addEventListener("click", click);
  return button;
}
function renderList() {
  const list = el("reminder-list");
  list.replaceChildren();
  for (const reminder of state.settings.reminders) {
    const row = document.createElement("article");
    row.className = "reminder-row" + (reminder.enabled ? "" : " disabled");
    row.dataset.id = reminder.id;
    const icon = document.createElement("div");
    icon.className = "reminder-icon";
    icon.innerHTML = reminderIcon(reminder.id);
    const info = document.createElement("div");
    info.className = "reminder-info";
    const title = document.createElement("h3");
    title.textContent = reminder.title;
    const meta = document.createElement("div");
    meta.className = "reminder-meta";
    meta.textContent =
      "每 " + reminder.intervalMin + " 分钟 · " + reminder.durationSec + " 秒";
    info.append(title, meta);
    const actions = document.createElement("div");
    actions.className = "row-actions";
    const toggle = makeButton(
      "",
      "enable-toggle",
      () =>
        void action(async () => {
          // Merge into the latest host state so editing one reminder cannot overwrite another.
          const settings = structuredClone(state.settings);
          const item = settings.reminders.find((r) => r.id === reminder.id);
          if (!item) throw new Error("提醒不存在");
          item.enabled = !item.enabled;
          state = await rpc.request.saveSettings(settings);
          render();
        }),
    );
    toggle.setAttribute("role", "switch");
    toggle.setAttribute("aria-checked", String(reminder.enabled));
    toggle.setAttribute(
      "aria-label",
      (reminder.enabled ? "关闭" : "开启") + reminder.title + "提醒",
    );
    const now = makeButton(
      "立即提醒",
      "button remind-now",
      () =>
        void action(async () => {
          if (!(await rpc.request.testReminder({ id: reminder.id })))
            throw new Error("已有提醒正在展示，请稍后再试。");
        }),
    );
    now.setAttribute("aria-label", "立即提醒：" + reminder.title);
    const reset = makeButton(
      "重置时间",
      "button reset-time",
      () =>
        void action(async () => {
          state = await rpc.request.resetReminder({ id: reminder.id });
          render();
        }),
    );
    reset.setAttribute("aria-label", "重置时间：" + reminder.title);
    reset.title = "按已设置的间隔重新计时，不改变暂停或开关状态";
    const settings = makeButton("设置", "button row-settings", () =>
      openEditor(reminder.id),
    );
    settings.setAttribute("aria-label", "设置：" + reminder.title);
    actions.append(toggle, now, reset, settings);
    row.append(icon, info, actions);
    list.append(row);
  }
}
function render() {
  const enabled = state.settings.reminders.filter((r) => r.enabled);
  const next = enabled.reduce<ReminderDefinition | undefined>(
    (best, r) =>
      !best ||
      (state.remaining[r.id] ?? Infinity) <
        (state.remaining[best.id] ?? Infinity)
        ? r
        : best,
    undefined,
  );
  el("next-title").textContent = next ? next.title : "暂无开启的提醒";
  el("countdown").textContent = next
    ? formatTime(state.remaining[next.id] ?? 0)
    : "--:--";
  el("run-state").textContent = !state.running
    ? "已暂停"
    : enabled.length
      ? "运行中"
      : "已关闭";
  el("run-state").classList.toggle("paused", !state.running);
  el("run-state").classList.toggle("idle", state.running && !enabled.length);
  el("next-note").textContent = next
    ? getBackground(next.background).poem
    : "开启任意提醒后，这里会显示下一句提醒。";
  el("pause-btn").textContent = state.running ? "暂停" : "继续";
  el("reminder-summary").textContent =
    enabled.length + " / " + state.settings.reminders.length + " 已开启";
  const fingerprint = JSON.stringify(state.settings);
  if (fingerprint !== settingsFingerprint) {
    settingsFingerprint = fingerprint;
    renderList();
  }
  showError(state.error);
  syncDisabled();
}
function syncDisabled() {
  document.querySelectorAll<HTMLButtonElement>("button").forEach((button) => {
    button.disabled = busy || !loaded;
  });
  el<HTMLButtonElement>("add-reminder").disabled ||=
    state.settings.reminders.length >= 32;
  const silentPreview = document.querySelector<HTMLButtonElement>(
    '[data-preview="none"]',
  );
  if (silentPreview) silentPreview.disabled = true;
}
async function action(fn: () => Promise<void>) {
  if (busy || !loaded) return;
  // Disabling buttons while a request runs would drop the keyboard focus, so remember where it was.
  const previous = document.activeElement as HTMLElement | null;
  const focusKey = previous?.getAttribute("aria-label") ?? null;
  busy = true;
  syncDisabled();
  showError(null, dialog.open);
  try {
    await fn();
  } catch (e) {
    showError(e instanceof Error ? e.message : "操作失败，请重试", dialog.open);
  } finally {
    busy = false;
    syncDisabled();
    restoreFocus(previous, focusKey);
  }
}
function restoreFocus(previous: HTMLElement | null, focusKey: string | null) {
  if (!focusKey || document.activeElement !== document.body) return;
  const target =
    previous?.isConnected &&
    !(previous as HTMLButtonElement).disabled
      ? previous
      : (Array.from(
          document.querySelectorAll<HTMLButtonElement>("[aria-label]"),
        ).find((item) => item.getAttribute("aria-label") === focusKey && !item.disabled) ?? null);
  target?.focus();
}
function renderSoundOptions(selected: SoundId) {
  const container = el("sound-options");
  container.replaceChildren();
  for (const option of [
    ...SOUND_OPTIONS,
    { id: "none" as const, label: "静音" },
  ]) {
    const card = document.createElement("div");
    card.className =
      "sound-option" + (option.id === selected ? " selected" : "");
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "sound";
    radio.value = option.id;
    radio.checked = option.id === selected;
    radio.addEventListener("change", () => {
      document
        .querySelectorAll<HTMLElement>(".sound-option")
        .forEach((item) =>
          item.classList.toggle(
            "selected",
            !!item.querySelector<HTMLInputElement>("input")?.checked,
          ),
        );
      if (radio.value === "none") void rpc.request.stopPreview();
    });
    label.append(radio, document.createTextNode(option.label));
    card.append(label);
    if (option.id !== "none") {
      const preview = makeButton(
        "试听",
        "preview",
        () =>
          void action(async () => {
            if (!(await rpc.request.previewSound({ sound: option.id })))
              throw new Error("无法播放音效，请重试。");
          }),
      );
      preview.setAttribute("aria-label", "试听" + option.label);
      preview.dataset.preview = option.id;
      card.append(preview);
    }
    container.append(card);
  }
}
function updateDurationPresets() {
  const duration = Number(el<HTMLInputElement>("duration-number").value);
  document
    .querySelectorAll<HTMLElement>("[data-duration]")
    .forEach((button) =>
      button.classList.toggle(
        "selected",
        Number(button.dataset.duration) === duration,
      ),
    );
}
function chooseBackground(id: string) {
  if (!editing || busy) return;
  editing.background = validateBackground(id);
  document
    .querySelectorAll<HTMLButtonElement>("[data-background]")
    .forEach((button) => {
      const selected = button.dataset.background === editing!.background;
      button.setAttribute("aria-checked", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
}
function renderBackgroundOptions() {
  const container = el("background-options");
  container.replaceChildren();
  for (const option of BACKGROUND_OPTIONS) {
    const button = makeButton("", "background-option", () =>
      chooseBackground(option.id),
    );
    button.dataset.background = option.id;
    button.setAttribute("role", "radio");
    button.setAttribute("aria-label", option.label);
    const image = document.createElement("img");
    image.src = backgroundImage(option.id);
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    button.addEventListener("dblclick", () => openPreview(option.id));
    const caption = document.createElement("span");
    caption.className = "background-caption";
    caption.textContent = option.label;
    const poem = document.createElement("span");
    poem.className = "background-poem";
    poem.textContent = option.poem;
    const check = document.createElement("span");
    check.className = "background-check";
    check.setAttribute("aria-hidden", "true");
    check.textContent = "✓";
    const meta = document.createElement("span");
    meta.append(caption, poem);
    button.append(image, meta, check);
    button.title = "双击或按空格预览";
    button.setAttribute("aria-keyshortcuts", "Space");
    const card = document.createElement("div");
    card.className = "background-card";
    const expand = makeButton("", "background-expand", () =>
      openPreview(option.id),
    );
    expand.setAttribute("aria-label", "放大预览：" + option.label);
    expand.title = "放大预览";
    expand.innerHTML =
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3H3v3m7-3h3v3M3 10v3h3m7-3v3h-3"></path></svg>';
    card.append(button, expand);
    container.append(card);
    button.addEventListener("keydown", (event) => {
      // Space opens Quick Look; arrows move selection while keeping focus visible.
      if (event.key === " " || event.key === "Spacebar") {
        event.preventDefault();
        if (!event.repeat) openPreview(option.id);
        return;
      }
      const move =
        event.key === "ArrowRight" || event.key === "ArrowDown"
          ? 1
          : event.key === "ArrowLeft" || event.key === "ArrowUp"
            ? -1
            : 0;
      if (!move) return;
      event.preventDefault();
      const index = BACKGROUND_OPTIONS.findIndex(
        (item) => item.id === option.id,
      );
      const next =
        BACKGROUND_OPTIONS[
          (index + move + BACKGROUND_OPTIONS.length) % BACKGROUND_OPTIONS.length
        ]!;
      chooseBackground(next.id);
      container
        .querySelectorAll<HTMLButtonElement>("[data-background]")
        [
          (index + move + BACKGROUND_OPTIONS.length) % BACKGROUND_OPTIONS.length
        ]?.focus();
    });
  }
  chooseBackground(editing?.background ?? DEFAULT_BACKGROUND);
}
el<HTMLImageElement>("preview-image").addEventListener("load", () => {
  el("preview-image").hidden = false;
  el("preview-status").hidden = true;
});
el<HTMLImageElement>("preview-image").addEventListener("error", () => {
  el("preview-image").hidden = true;
  el("preview-status").hidden = false;
  el("preview-status").textContent = "图片无法加载";
});
function showPreview(index: number) {
  if (index < 0 || index >= BACKGROUND_OPTIONS.length) return;
  previewIndex = index;
  const option = BACKGROUND_OPTIONS[index]!;
  const image = el<HTMLImageElement>("preview-image");
  image.hidden = true;
  el("preview-status").hidden = false;
  el("preview-status").textContent = "正在加载…";
  image.src = backgroundImage(option.id);
  if (image.complete && image.naturalWidth > 0) {
    image.hidden = false;
    el("preview-status").hidden = true;
  }
  image.alt = option.poem ? option.label + "：" + option.poem : option.label;
  el("preview-title").textContent =
    String(index + 1) +
    " / " +
    String(BACKGROUND_OPTIONS.length) +
    " · " +
    option.label;
  el<HTMLButtonElement>("preview-use").textContent =
    editing?.background === option.id ? "已选择" : "设为提醒画面";
}
function openPreview(id: string) {
  const index = BACKGROUND_OPTIONS.findIndex((option) => option.id === id);
  if (index < 0 || busy || !loaded || !dialog.open) return;
  previewReturnFocus = document.activeElement as HTMLElement;
  showPreview(index);
  if (!previewDialog.open) previewDialog.showModal();
  previewDialog.focus();
}
function closePreview() {
  if (!previewDialog.open) return;
  previewDialog.close();
  previewIndex = -1;
  if (previewReturnFocus?.isConnected) previewReturnFocus.focus();
}
function previewStep(delta: number) {
  if (previewIndex < 0) return;
  const next =
    (previewIndex + delta + BACKGROUND_OPTIONS.length) %
    BACKGROUND_OPTIONS.length;
  showPreview(next);
}
el("preview-previous").addEventListener("click", () => previewStep(-1));
el("preview-next").addEventListener("click", () => previewStep(1));
el("preview-close").addEventListener("click", closePreview);
el("preview-use").addEventListener("click", () => {
  if (previewIndex < 0) return;
  chooseBackground(BACKGROUND_OPTIONS[previewIndex]!.id);
  closePreview();
});
previewDialog.addEventListener("click", (event) => {
  if (event.target !== previewDialog) return;
  const rect = previewDialog.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    closePreview();
});
previewDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  closePreview();
});
previewDialog.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    previewStep(event.key === "ArrowRight" ? 1 : -1);
  } else if (event.key === " " || event.key === "Spacebar") {
    // Quick Look convention: Space closes the preview. Held keys must not re-trigger.
    event.preventDefault();
    if (!event.repeat) closePreview();
  }
});
function switchSettingsTab(pictures: boolean) {
  el("details-panel").hidden = pictures;
  el("pictures-panel").hidden = !pictures;
  for (const [id, selected] of [
    ["details-tab", !pictures],
    ["pictures-tab", pictures],
  ] as const) {
    el(id).setAttribute("aria-selected", String(selected));
    el(id).tabIndex = selected ? 0 : -1;
  }
}
el("details-tab").addEventListener("click", () => switchSettingsTab(false));
el("pictures-tab").addEventListener("click", () => switchSettingsTab(true));
for (const id of ["details-tab", "pictures-tab"])
  el(id).addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const pictures = id === "details-tab";
    switchSettingsTab(pictures);
    el(pictures ? "pictures-tab" : "details-tab").focus();
  });
function openEditor(id?: string) {
  if (busy || !loaded) return;
  creating = !id;
  const current = id
    ? state.settings.reminders.find((r) => r.id === id)
    : undefined;
  if (id && !current) return;
  editing = current
    ? structuredClone(current)
    : {
        id: crypto.randomUUID(),
        title: "",
        message: "",
        intervalMin: 45,
        durationSec: 10,
        enabled: true,
        sound: "bell",
        background: DEFAULT_BACKGROUND,
      };
  returnFocus = document.activeElement as HTMLElement;
  const custom = editing.id !== "stand" && editing.id !== "water";
  el("dialog-title").textContent = creating
    ? "添加提醒"
    : editing.title + "设置";
  el("custom-fields").hidden = !custom;
  el<HTMLInputElement>("reminder-name").value = editing.title;
  el<HTMLInputElement>("interval-number").value = String(editing.intervalMin);
  el<HTMLInputElement>("interval-range").max = String(
    Math.max(180, editing.intervalMin),
  );
  el<HTMLInputElement>("interval-range").value = String(editing.intervalMin);
  el<HTMLInputElement>("duration-number").value = String(editing.durationSec);
  el("delete-reminder").hidden = creating || !custom;
  el("save-settings").textContent = creating ? "添加" : "保存";
  showError(null, true);
  renderSoundOptions(editing.sound);
  updateDurationPresets();
  renderBackgroundOptions();
  switchSettingsTab(false);
  dialog.showModal();
  (custom ? el("reminder-name") : el("interval-number")).focus();
}
function closeEditor() {
  closePreview();
  dialog.close();
  editing = null;
  void rpc.request.stopPreview().catch(() => {});
  if (returnFocus?.isConnected) returnFocus.focus();
  else el("add-reminder").focus();
}
el("pause-btn").addEventListener(
  "click",
  () =>
    void action(async () => {
      state = await rpc.request.togglePause();
      render();
    }),
);
el("add-reminder").addEventListener("click", () => openEditor());
el("close-dialog").addEventListener("click", closeEditor);
el("cancel-settings").addEventListener("click", closeEditor);
dialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  if (!busy) closeEditor();
});
el<HTMLInputElement>("interval-range").addEventListener("input", () => {
  el<HTMLInputElement>("interval-number").value =
    el<HTMLInputElement>("interval-range").value;
});
el<HTMLInputElement>("interval-number").addEventListener("input", () => {
  const input = el<HTMLInputElement>("interval-number");
  el<HTMLInputElement>("interval-range").max = String(
    Math.max(180, Math.min(1440, Number(input.value))),
  );
  el<HTMLInputElement>("interval-range").value = input.value;
});
document.querySelectorAll<HTMLElement>("[data-duration]").forEach((button) =>
  button.addEventListener("click", () => {
    el<HTMLInputElement>("duration-number").value = button.dataset.duration!;
    updateDurationPresets();
  }),
);
el("duration-number").addEventListener("input", updateDurationPresets);
el("reminder-form").addEventListener("submit", (event) => {
  event.preventDefault();
  void action(async () => {
    if (!editing) return;
    const settings = structuredClone(state.settings);
    const index = settings.reminders.findIndex((r) => r.id === editing!.id);
    if (!creating && index < 0)
      throw new Error("提醒已被删除，请关闭设置后重试。");
    const sound = document.querySelector<HTMLInputElement>(
      'input[name="sound"]:checked',
    )!.value;
    const reminder = validateReminder({
      ...editing,
      enabled: index >= 0 ? settings.reminders[index]!.enabled : true,
      title: el<HTMLInputElement>("reminder-name").value,
      intervalMin: Number(el<HTMLInputElement>("interval-number").value),
      durationSec: Number(el<HTMLInputElement>("duration-number").value),
      sound,
      background: validateBackground(editing.background),
    });
    if (creating) settings.reminders.push(reminder);
    else settings.reminders[index] = reminder;
    state = await rpc.request.saveSettings(validateSettings(settings));
    render();
    closeEditor();
  });
});
el("delete-reminder").addEventListener(
  "click",
  () =>
    void action(async () => {
      if (!editing || ["stand", "water"].includes(editing.id)) return;
      const settings = {
        reminders: state.settings.reminders.filter((r) => r.id !== editing!.id),
      };
      state = await rpc.request.saveSettings(validateSettings(settings));
      render();
      closeEditor();
    }),
);
render();
void rpc.request
  .getState()
  .then((next) => {
    state = next;
    loaded = true;
    render();
  })
  .catch((error) => {
    showError(
      error instanceof Error ? error.message : "无法读取提醒，请重启应用。",
    );
  });
