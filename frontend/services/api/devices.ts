import { requestJson } from "./client";
import type { AccessibilitySettings, Device, RegisterDeviceInput } from "@/types/api";

export async function registerDevice(input: RegisterDeviceInput) {
  return requestJson<{ data: { device: { id: string; accessibility: AccessibilitySettings } } }>(
    "/api/v1/devices",
    { method: "POST", body: JSON.stringify(input) }
  );
}

export async function fetchMyAccessibility() {
  return requestJson<{ data: { accessibility: AccessibilitySettings; deviceId: string | null } }>(
    "/api/v1/devices/me/accessibility",
    { method: "GET" }
  );
}

export async function updateMyAccessibility(input: Partial<AccessibilitySettings>) {
  return requestJson<{ data: { accessibility: AccessibilitySettings; deviceId: string } }>(
    "/api/v1/devices/me/accessibility",
    { method: "PATCH", body: JSON.stringify(input) }
  );
}

export async function listMyDevices() {
  return requestJson<{ data: { devices: Device[] } }>("/api/v1/devices", {
    method: "GET",
  });
}

export async function revokeDevice(deviceId: string) {
  return requestJson<{ data: { revoked: true } }>(`/api/v1/devices/${deviceId}`, {
    method: "DELETE",
  });
}

export async function updateMySecurity(input: { appLockEnabled: boolean }) {
  return requestJson<{ data: { security: { appLockEnabled: boolean }; deviceId: string } }>(
    "/api/v1/devices/me/security",
    { method: "PATCH", body: JSON.stringify(input) },
  );
}
