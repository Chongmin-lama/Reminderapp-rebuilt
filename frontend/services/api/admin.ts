import { requestJson } from "./client";
import type {
  AdminDashboardResponse,
  AdminUserDetailResponse,
  AdminUserListResponse,
  AuditLogResponse,
} from "@/types/api";

function buildQuery(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
}

export async function fetchAdminDashboard() {
  return requestJson<AdminDashboardResponse>("/api/v1/admin/dashboard", { method: "GET" });
}

export async function fetchAdminUsers(params: {
  role?: string;
  status?: string;
  search?: string;
  limit?: number;
} = {}) {
  return requestJson<AdminUserListResponse>(`/api/v1/admin/users${buildQuery(params)}`, {
    method: "GET",
  });
}

export async function fetchAdminUserDetail(userId: string) {
  return requestJson<AdminUserDetailResponse>(`/api/v1/admin/users/${userId}`, {
    method: "GET",
  });
}

export async function updateAdminUserStatus(userId: string, status: string) {
  return requestJson<{ data: { user: { id: string; status: string } } }>(
    `/api/v1/admin/users/${userId}/status`,
    { method: "PATCH", body: JSON.stringify({ status }) }
  );
}

export async function fetchAuditLog(params: { limit?: number; result?: string } = {}) {
  return requestJson<AuditLogResponse>(`/api/v1/admin/audit-log${buildQuery(params)}`, {
    method: "GET",
  });
}

export async function fetchAdminSystemSettings() {
  return requestJson<{
    data: {
      settings: {
        defaultMissedTaskAlertMinutes: number;
        defaultCheckInTimeMinute: number;
        maximumImageBytes: number;
        maximumVoiceSeconds: number;
        otpExpiryMinutes: number;
        auditRetentionDays: number;
        maintenanceMode: boolean;
        notificationTemplates?: {
          taskReminder?: string;
          missedTask?: string;
          missedCheckIn?: string;
          dailySummary?: string;
        };
      };
    };
  }>("/api/v1/admin/settings", { method: "GET" });
}

export async function updateAdminSystemSettings(input: {
  defaultMissedTaskAlertMinutes?: number;
  defaultCheckInTimeMinute?: number;
  maximumImageBytes?: number;
  maximumVoiceSeconds?: number;
  otpExpiryMinutes?: number;
  auditRetentionDays?: number;
  maintenanceMode?: boolean;
}) {
  return requestJson<{
    data: {
      settings: {
        defaultMissedTaskAlertMinutes: number;
        defaultCheckInTimeMinute: number;
        maximumImageBytes: number;
        maximumVoiceSeconds: number;
        otpExpiryMinutes: number;
        auditRetentionDays: number;
        maintenanceMode: boolean;
      };
    };
  }>("/api/v1/admin/settings", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}
