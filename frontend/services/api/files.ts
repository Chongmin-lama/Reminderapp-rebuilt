import * as FileSystem from "expo-file-system/legacy";
import { apiBaseUrl, ApiClientError } from "./client";
import { getAccessToken } from "@/services/auth/session-storage";
import type { MediaAsset, UploadPurpose } from "@/types/api";

/**
 * File upload.
 *
 * The file is read as base64 and posted as JSON in `data` (a data URI). This
 * deliberately avoids React Native's native multipart/FormData path, which can
 * fail mid-upload on some devices, and the backend accepts both this JSON shape
 * and the multipart form.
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
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const payload: Record<string, unknown> = {
    data: `data:${mimeType};base64,${base64}`,
    purpose,
    mimeType,
  };
  if (fileName) payload.fileName = fileName;
  if (relationshipId) payload.relationshipId = relationshipId;
  if (durationSeconds !== undefined) payload.durationSeconds = Math.round(durationSeconds);

  const token = await getAccessToken();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);

  try {
    const response = await fetch(`${apiBaseUrl}/api/v1/files`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    const text = await response.text();
    const parsed = text ? JSON.parse(text) : undefined;
    const errorBody = parsed?.error;

    if (!response.ok) {
      throw new ApiClientError({
        status: response.status,
        code: errorBody?.code || "UPLOAD_FAILED",
        message: errorBody?.message || "The file could not be uploaded.",
        fieldErrors: errorBody?.fieldErrors,
      });
    }

    return parsed.data.asset as MediaAsset;
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    if (error instanceof SyntaxError) {
      throw new ApiClientError({
        code: "UPLOAD_FAILED",
        message: "The server did not accept the file. Please try again.",
      });
    }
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
