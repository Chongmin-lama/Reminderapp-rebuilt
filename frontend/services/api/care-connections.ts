import { requestJson } from "./client";
import type {
  CarePermissions,
  CreateSecondaryUserInput,
  CreateSecondaryUserResponse,
  ListConnectionsResponse,
} from "@/types/api";

export async function listConnections() {
  return requestJson<ListConnectionsResponse>("/api/v1/care-connections", { method: "GET" });
}

export async function createSecondaryUser(input: CreateSecondaryUserInput) {
  return requestJson<CreateSecondaryUserResponse>(
    "/api/v1/care-connections/secondary-users",
    { method: "POST", body: JSON.stringify(input) }
  );
}

/**
 * Changes what a caregiver can see.
 *
 * Owner-controlled: the API refuses this for a caregiver, because a caregiver
 * calling it would be granting themselves access.
 */
export async function updatePermissions(
  relationshipId: string,
  permissions: Partial<CarePermissions>
) {
  return requestJson<{ data: { id: string; permissions: CarePermissions } }>(
    `/api/v1/care-connections/${relationshipId}/permissions`,
    { method: "PATCH", body: JSON.stringify({ permissions }) }
  );
}

export async function updateConnectionStatus(
  relationshipId: string,
  status: "active" | "paused" | "revoked"
) {
  return requestJson<{ data: { id: string; status: string } }>(
    `/api/v1/care-connections/${relationshipId}/status`,
    { method: "PATCH", body: JSON.stringify({ status }) }
  );
}

/**
 * Issues a new temporary password for a care receiver.
 *
 * Requires the `manageCredentials` permission, which is OFF by default:
 * helping someone back into their account is a real need, but it is also the
 * most sensitive caregiver capability, so the person has to grant it.
 */
export async function resetSecondaryPassword(
  relationshipId: string,
  temporaryPassword: string
) {
  return requestJson<{ data: { temporaryPassword: string } }>(
    `/api/v1/care-connections/${relationshipId}/reset-password`,
    { method: "POST", body: JSON.stringify({ temporaryPassword }) }
  );
}
