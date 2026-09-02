import { requestJson } from "./client";
import type { CaregiverDashboardResponse, SecondaryHomeResponse } from "@/types/api";

export async function fetchCaregiverDashboard() {
  return requestJson<CaregiverDashboardResponse>("/api/v1/dashboard/caregiver", {
    method: "GET",
  });
}

export async function fetchSecondaryHome() {
  return requestJson<SecondaryHomeResponse>("/api/v1/dashboard/home", { method: "GET" });
}
