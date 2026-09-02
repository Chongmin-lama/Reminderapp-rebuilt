import { apiBaseUrl, requestJson } from "./client";
import { getAccessToken } from "@/services/auth/session-storage";
import type { ReportPeriod, ReportResponse } from "@/types/api";

function buildQuery(params: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, value);
  }
  return query.toString();
}

export async function fetchReport(params: {
  period: ReportPeriod;
  secondaryUserId?: string;
  localDate?: string;
  fromLocalDate?: string;
  toLocalDate?: string;
}) {
  return requestJson<ReportResponse>(`/api/v1/reports?${buildQuery(params)}`, { method: "GET" });
}

/**
 * A download URL for a PDF or CSV export.
 *
 * The endpoint requires a bearer token, so the caller must pass the returned
 * headers to whatever performs the download (expo-file-system's
 * downloadAsync accepts them). A bare Linking.openURL would arrive
 * unauthenticated and receive a 401.
 */
export async function buildExportRequest(params: {
  format: "pdf" | "csv";
  period: ReportPeriod;
  secondaryUserId?: string;
  localDate?: string;
  fromLocalDate?: string;
  toLocalDate?: string;
}) {
  const token = await getAccessToken();
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;

  return {
    url: `${apiBaseUrl}/api/v1/reports?${buildQuery(params)}`,
    headers,
  };
}
