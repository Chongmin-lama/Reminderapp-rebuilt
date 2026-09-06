import { requestJson } from "./client";
import type {
  CheckInStatusResponse,
  ListCheckInsResponse,
  SubmitCheckInInput,
  SubmitCheckInResponse,
  TodayCheckInResponse,
} from "@/types/api";

export async function fetchTodayCheckIn() {
  return requestJson<TodayCheckInResponse>("/api/v1/check-ins/today", { method: "GET" });
}

export async function submitCheckIn(input: SubmitCheckInInput) {
  return requestJson<SubmitCheckInResponse>("/api/v1/check-ins", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function listCheckIns(params: {
  secondaryUserId?: string;
  fromLocalDate?: string;
  toLocalDate?: string;
  limit?: number;
} = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, String(value));
  }
  const suffix = query.toString() ? `?${query}` : "";

  return requestJson<ListCheckInsResponse>(`/api/v1/check-ins${suffix}`, { method: "GET" });
}

export async function fetchCheckInStatus(secondaryUserId: string) {
  return requestJson<CheckInStatusResponse>(`/api/v1/check-ins/status/${secondaryUserId}`, {
    method: "GET",
  });
}

export async function updateCheckInSchedule(
  secondaryUserId: string,
  input: {
    timeMinute?: number;
    reminderLeadMinutes?: number;
    missedAfterMinutes?: number;
    missedAlertEnabled?: boolean;
  }
) {
  return requestJson<{
    data: {
      schedule: {
        id: string;
        timeMinute: number;
        reminderLeadMinutes: number;
        missedAfterMinutes: number;
        missedAlertEnabled: boolean;
        timezone: string;
      };
    };
  }>(`/api/v1/check-ins/schedule/${secondaryUserId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}
