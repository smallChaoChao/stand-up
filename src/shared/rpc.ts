import type { Settings, Snapshot, ReminderKind, ReminderSession } from "./model";

export type ConsoleRPC = {
  bun: {
    requests: {
      getState: { params: undefined; response: Snapshot };
      saveSettings: { params: Settings; response: Snapshot };
      togglePause: { params: undefined; response: Snapshot };
      testReminder: { params: { kind: ReminderKind }; response: boolean };
    };
    messages: {};
  };
  webview: { requests: {}; messages: { stateChanged: Snapshot; navigate: "console" | "settings" } };
};
export type ReminderRPC = {
  bun: {
    requests: {
      getReminder: { params: undefined; response: ReminderSession | null };
      ready: { params: { id: string }; response: boolean };
      dismiss: { params: { id: string }; response: boolean };
    };
    messages: {};
  };
  webview: { requests: {}; messages: { started: ReminderSession } };
};
