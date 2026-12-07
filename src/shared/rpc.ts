import type { Settings, Snapshot, ReminderSession, SoundId } from "./model";
export type ConsoleRPC = {
  bun: {
    requests: {
      getState: { params: undefined; response: Snapshot };
      saveSettings: { params: Settings; response: Snapshot };
      togglePause: { params: undefined; response: Snapshot };
      testReminder: { params: { id: string }; response: boolean };
      resetReminder: { params: { id: string }; response: Snapshot };
      previewSound: { params: { sound: SoundId }; response: boolean };
      stopPreview: { params: undefined; response: boolean };
    };
    messages: {};
  };
  webview: { requests: {}; messages: { stateChanged: Snapshot } };
};
export type ReminderRPC = {
  bun: {
    requests: {
      getReminder: { params: undefined; response: ReminderSession | null };
      ready: { params: { id: string }; response: boolean };
      dismiss: { params: { id: string }; response: boolean };
      loadFailed: { params: { id: string }; response: boolean };
    };
    messages: {};
  };
  webview: { requests: {}; messages: { started: ReminderSession } };
};
