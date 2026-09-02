import { requestJson } from "./client";
import type {
  CompleteOccurrenceInput,
  CompleteOccurrenceResponse,
  CreateTaskInput,
  CreateTaskResponse,
  ListOccurrencesResponse,
} from "@/types/api";

function buildQuery(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, String(value));
  }
  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
}

export async function listOccurrences(params: {
  assignedToUserId?: string;
  localDate?: string;
  fromLocalDate?: string;
  toLocalDate?: string;
  state?: string;
  limit?: number;
} = {}) {
  return requestJson<ListOccurrencesResponse>(
    `/api/v1/tasks/occurrences${buildQuery(params)}`,
    { method: "GET" }
  );
}

export async function createTask(input: CreateTaskInput) {
  return requestJson<CreateTaskResponse>("/api/v1/tasks", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function completeOccurrence(occurrenceId: string, input: CompleteOccurrenceInput) {
  return requestJson<CompleteOccurrenceResponse>(
    `/api/v1/tasks/occurrences/${occurrenceId}/complete`,
    { method: "POST", body: JSON.stringify(input) }
  );
}

export async function snoozeOccurrence(occurrenceId: string, minutes: number) {
  return requestJson<{ data: unknown }>(
    `/api/v1/tasks/occurrences/${occurrenceId}/snooze`,
    { method: "POST", body: JSON.stringify({ minutes }) }
  );
}
