import { apiBaseUrl, ApiClientError } from "./client";
import { getAccessToken } from "@/services/auth/session-storage";
import type { MediaAsset, UploadPurpose } from "@/types/api";

/**
 * File upload.
 *
 * Uses FormData rather than requestJson because the body is multipart, not
 * JSON. The bearer token is attached the same way, and the content-type header
 * is deliberately NOT set: fetch must generate it so the multipart boundary is
 * correct.
 */
export async function uploadFile({
  uri,
  purpose,
  mimeType,
  fileName,
  relationshipId,
  durationSeconds,
}: {
  uri: string;
  purpose: UploadPurpose;
  mimeType: string;
  fileName: string;
  relationshipId?: string;
  durationSeconds?: number;
}): Promise<MediaAsset> {
  const form = new FormData();

  // React Native's FormData accepts this shape for a local file URI.
  form.append("file", { uri, name: fileName, type: mimeType } as unknown as Blob);
  form.append("purpose", purpose);
  if (relationshipId) form.append("relationshipId", relationshipId);
  if (durationSeconds !== undefined) {
    form.append("durationSeconds", String(Math.round(durationSeconds)));
  }

  const token = await getAccessToken();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);

  try {
    const response = await fetch(`${apiBaseUrl}/api/v1/files`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        accept: "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: form,
    });

    const text = await response.text();
    const payload = text ? JSON.parse(text) : undefined;

    if (!response.ok) {
      throw new ApiClientError({
        status: response.status,
        code: payload?.error?.code || "UPLOAD_FAILED",
        message: payload?.error?.message || "The file could not be uploaded.",
        fieldErrors: payload?.error?.fieldErrors,
      });
    }

    return payload.data.asset as MediaAsset;
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiClientError({
        code: "REQUEST_TIMEOUT",
        message: "The upload took too long. Check your connection and try again.",
      });
    }
    throw new ApiClientError({
      code: "NETWORK_ERROR",
      message: "The file could not be uploaded. Check your connection and try again.",
    });
  } finally {
    clearTimeout(timeout);
  }
}

/** Authenticated URL for playing or displaying an uploaded file. */
export function fileUrl(assetId: string) {
  return `${apiBaseUrl}/api/v1/files/${assetId}`;
}

/** Files are permission-protected, so playback needs the bearer header. */
export async function fileAuthHeaders() {
  const token = await getAccessToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}
