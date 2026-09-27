import type { ApiErrorEnvelope } from "@/types/api";
import { getAccessToken } from "@/services/auth/session-storage";

// AuthProvider registers this once so API code can end an invalid session
// without importing React state or router code.
let handleUnauthorized: (() => void | Promise<void>) | null = null;

export function setUnauthorizedHandler(handler: (() => void | Promise<void>) | null) {
  handleUnauthorized = handler;
}

const fallbackApiUrl = "http://10.0.2.2:5000";

export const apiBaseUrl = (
  process.env.EXPO_PUBLIC_API_URL || fallbackApiUrl
).replace(/\/+$/, "");

export class ApiClientError extends Error {
  status?: number;
  code: string;
  fieldErrors?: Record<string, string>;
  requestId?: string;

  constructor({
    message,
    code,
    status,
    fieldErrors,
    requestId,
  }: {
    message: string;
    code: string;
    status?: number;
    fieldErrors?: Record<string, string>;
    requestId?: string;
  }) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.requestId = requestId;
  }
}

type RequestOptions = RequestInit & {
  /** Set false for the login and registration endpoints. */
  authenticated?: boolean;
};

export async function requestJson<T>(
  path: string,
  options: RequestOptions
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  const { authenticated = true, ...requestInit } = options;

  // Every authenticated call attaches the stored bearer token. Screens never
  // handle the token themselves, so it cannot be forgotten on a new screen.
  const authHeaders: Record<string, string> = {};
  if (authenticated) {
    const token = await getAccessToken();
    if (token) authHeaders.authorization = `Bearer ${token}`;
  }

  try {
    const response = await fetch(`${apiBaseUrl}${path}`, {
      ...requestInit,
      signal: controller.signal,
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        ...authHeaders,
        ...requestInit.headers,
      },
    });

    const text = await response.text();
    let payload: unknown;

    try {
      payload = text ? JSON.parse(text) : undefined;
    } catch {
      throw new ApiClientError({
        status: response.status,
        code: "INVALID_API_RESPONSE",
        message: "The server returned an invalid response.",
      });
    }

    if (!response.ok) {
      const apiError = payload as ApiErrorEnvelope | undefined;
      // Expired, revoked and suspended-account tokens all arrive as 401. End
      // the local session immediately so RoleGuard returns the user to login
      // instead of leaving them on a screen that can only show an error.
      if (response.status === 401 && authenticated) {
        console.warn(
          `[auth] 401 from ${path} (code=${apiError?.error?.code})`,
        );
        await handleUnauthorized?.();
      }
      throw new ApiClientError({
        status: response.status,
        code: apiError?.error?.code || "REQUEST_FAILED",
        message: apiError?.error?.message || "The request could not be completed.",
        fieldErrors: apiError?.error?.fieldErrors,
        requestId: apiError?.error?.requestId,
      });
    }

    return payload as T;
  } catch (error) {
    if (error instanceof ApiClientError) throw error;

    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiClientError({
        code: "REQUEST_TIMEOUT",
        message: `Could not reach: ${apiBaseUrl}`,
      });
    }

    throw new ApiClientError({
      code: "NETWORK_ERROR",
      message:
        "Could not reach the server. Check that the backend is running and try again.",
    });
  } finally {
    clearTimeout(timeout);
  }
}
