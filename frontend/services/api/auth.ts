import { requestJson } from "./client";
import type {
  ChangePasswordInput,
  ChangePasswordResponse,
  CurrentUserResponse,
  LoginAdminInput,
  LoginAdminResponse,
  LoginInput,
  LoginResponse,
  LoginPrimaryInput,
  LoginPrimaryResponse,
  LoginSecondaryInput,
  LoginSecondaryResponse,
  RegisterPrimaryInput,
  RegisterPrimaryResponse,
  SafeUser,
  UpdateCurrentUserInput,
  UpdateCurrentUserResponse,
} from "@/types/api";

export function normalizePrimaryPhone(value: string): string | null {
  const trimmed = value.trim();
  const compact = trimmed.startsWith("+")
    ? `+${trimmed.slice(1).replace(/\D/g, "")}`
    : trimmed.replace(/\D/g, "");

  if (/^\+[1-9]\d{6,14}$/.test(compact)) return compact;
  if (/^977\d{7,12}$/.test(compact)) return `+${compact}`;
  if (/^9\d{9}$/.test(compact)) return `+977${compact}`;
  return null;
}

export function passwordByteLength(value: string): number {
  let bytes = 0;
  for (const character of value) {
    const codePoint = character.codePointAt(0) || 0;
    bytes +=
      codePoint <= 0x7f
        ? 1
        : codePoint <= 0x7ff
          ? 2
          : codePoint <= 0xffff
            ? 3
            : 4;
  }
  return bytes;
}

export async function registerPrimary(input: RegisterPrimaryInput) {
  return requestJson<RegisterPrimaryResponse>("/api/v1/auth/primary/register", {
    method: "POST",
    authenticated: false,
    body: JSON.stringify(input),
  });
}

export async function verifyPrimaryEmail(input: { email: string; otp: string }) {
  return requestJson<{ data: { user: SafeUser } }>(
    "/api/v1/auth/primary/verify-email",
    {
      method: "POST",
      authenticated: false,
      body: JSON.stringify(input),
    },
  );
}

export async function loginPrimary(input: LoginPrimaryInput) {
  return requestJson<LoginPrimaryResponse>("/api/v1/auth/primary/login", {
    method: "POST",
    authenticated: false,
    body: JSON.stringify(input),
  });
}

export async function login(input: LoginInput) {
  return requestJson<LoginResponse>("/api/v1/auth/login", {
    method: "POST",
    authenticated: false,
    body: JSON.stringify(input),
  });
}

export async function loginSecondary(input: LoginSecondaryInput) {
  return requestJson<LoginSecondaryResponse>("/api/v1/auth/secondary/login", {
    method: "POST",
    authenticated: false,
    body: JSON.stringify(input),
  });
}

/**
 * Admin sign-in. This previously did not exist: the admin screen navigated
 * straight to the admin stack with no server call, and displayed "Demo login:
 * 1 / 1" on screen. Admin access is now a real credential check.
 */
export async function loginAdmin(input: LoginAdminInput) {
  return requestJson<LoginAdminResponse>("/api/v1/auth/admin/login", {
    method: "POST",
    authenticated: false,
    body: JSON.stringify(input),
  });
}

/** Restores a session from the stored token; the server decides the role. */
export async function fetchCurrentUser() {
  return requestJson<CurrentUserResponse>("/api/v1/auth/me", { method: "GET" });
}

export async function updateCurrentUser(input: UpdateCurrentUserInput) {
  return requestJson<UpdateCurrentUserResponse>("/api/v1/auth/me", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function logout() {
  return requestJson<{ data: { loggedOut: true } }>("/api/v1/auth/logout", {
    method: "POST",
  });
}

export async function changePassword(input: ChangePasswordInput) {
  return requestJson<ChangePasswordResponse>("/api/v1/auth/change-password", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
