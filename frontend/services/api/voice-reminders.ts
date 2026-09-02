import { requestJson } from "./client";
import type { MediaAsset } from "@/types/api";

export async function attachVoiceReminder(taskId: string, assetId: string) {
  return requestJson<{ data: { taskId: string; voiceReminder: MediaAsset } }>(
    `/api/v1/tasks/${taskId}/voice-reminder`,
    { method: "POST", body: JSON.stringify({ assetId }) }
  );
}

export async function getVoiceReminder(taskId: string) {
  return requestJson<{ data: { voiceReminder: MediaAsset | null } }>(
    `/api/v1/tasks/${taskId}/voice-reminder`,
    { method: "GET" }
  );
}

export async function deleteVoiceReminder(taskId: string) {
  return requestJson<{ data: { removed: true } }>(`/api/v1/tasks/${taskId}/voice-reminder`, {
    method: "DELETE",
  });
}
