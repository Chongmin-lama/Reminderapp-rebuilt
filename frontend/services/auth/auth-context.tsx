import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";

import { ApiClientError, setUnauthorizedHandler } from "@/services/api/client";
import {
  fetchCurrentUser,
  login as loginRequest,
  loginAdmin as loginAdminRequest,
  loginPrimary as loginPrimaryRequest,
  loginSecondary as loginSecondaryRequest,
  logout as logoutRequest,
} from "@/services/api/auth";
import {
  clearAccessToken,
  getAccessToken,
  saveAccessToken,
} from "@/services/auth/session-storage";
import type {
  LoginAdminInput,
  LoginInput,
  LoginPrimaryInput,
  LoginSecondaryInput,
  SafeUser,
  UserRole,
} from "@/types/api";

/**
 * Single source of truth for who is signed in.
 *
 * Before this existed, each login screen stored a token and then navigated to a
 * hard-coded role stack, and nothing verified the session afterwards. The role
 * now comes from the server (GET /auth/me), so a client cannot promote itself
 * by navigating to a different route.
 */

type AuthStatus = "restoring" | "authenticated" | "signed-out";

type AuthContextValue = {
  status: AuthStatus;
  user: SafeUser | null;
  role: UserRole | null;
  mustChangePassword: boolean;
  sessionExpired: boolean;
  dismissSessionExpired: () => void;
  signInPrimary: (input: LoginPrimaryInput) => Promise<SafeUser>;
  signIn: (input: LoginInput) => Promise<SafeUser>;
  signInSecondary: (input: LoginSecondaryInput) => Promise<SafeUser>;
  signInAdmin: (input: LoginAdminInput) => Promise<SafeUser>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Returns the JWT expiry timestamp without trusting it for authorization.
 * The server remains the authority; this only lets the UI end a known-expired
 * local session even when the user has not opened another API screen yet. */
function accessTokenExpiresAt(token: string): number | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const value = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof value.exp === "number" ? value.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("restoring");
  const [user, setUser] = useState<SafeUser | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [accessTokenExpiresAtMs, setAccessTokenExpiresAtMs] = useState<
    number | null
  >(null);

  const endLocalSession = useCallback(async () => {
    await clearAccessToken();
    setUser(null);
    setStatus("signed-out");
    setAccessTokenExpiresAtMs(null);
  }, []);

  // A single 401 from one endpoint is not proof the session is dead: on web,
  // an early authenticated call can 401 right after a successful login even
  // though the token is valid. Re-validate with GET /auth/me before ending the
  // session, so only genuinely invalid tokens expire. The revalidation itself
  // 401s back here, so a flag stops it from recursing.
  let revalidating = false;
  const expireSession = useCallback(async () => {
    const token = await getAccessToken();
    if (token && !revalidating) {
      revalidating = true;
      try {
        await fetchCurrentUser();
        console.warn("[auth] 401 was spurious - session kept");
        return;
      } catch (error) {
        if (!(error instanceof ApiClientError) || error.status !== 401) {
          return;
        }
      } finally {
        revalidating = false;
      }
    }
    console.warn("[auth] expireSession: session genuinely invalid");
    await endLocalSession();
    setSessionExpired(true);
  }, [endLocalSession]);

  const applySession = useCallback(
    async (
      accessToken: string,
      nextUser: SafeUser,
      expiresInSeconds: number,
      rememberMe = true,
    ) => {
      await saveAccessToken(accessToken, rememberMe);
      // This server-provided value is part of the login contract. Using it here
      // makes the idle-session timer work consistently on every mobile runtime.
      setAccessTokenExpiresAtMs(Date.now() + expiresInSeconds * 1000);
      setSessionExpired(false);
      setUser(nextUser);
      setStatus("authenticated");
      return nextUser;
    },
    [],
  );

  const signOut = useCallback(async () => {
    try {
      await logoutRequest();
    } catch {
      // A failed logout call must never trap the user in a session they asked
      // to leave; the local token is cleared regardless.
    }
    await endLocalSession();
  }, [endLocalSession]);

  useEffect(() => {
    setUnauthorizedHandler(expireSession);
    return () => setUnauthorizedHandler(null);
  }, [expireSession]);

  const refresh = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setUser(null);
      setStatus("signed-out");
      return;
    }

    try {
      const response = await fetchCurrentUser();
      setAccessTokenExpiresAtMs(accessTokenExpiresAt(token));
      setUser(response.data.user);
      setStatus("authenticated");
    } catch (error) {
      // Expired, revoked or belonging to a suspended account: drop it.
      if (error instanceof ApiClientError && error.status === 401) {
        await endLocalSession();
        return;
      }
      // A network failure should not sign the user out; keep them signed in
      // and let individual screens show their own error state.
      setStatus(user ? "authenticated" : "signed-out");
    }
  }, [user, endLocalSession]);

  useEffect(() => {
    refresh();
    // Runs once on launch to restore a stored session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!accessTokenExpiresAtMs) return;

    const delay = Math.max(0, accessTokenExpiresAtMs - Date.now());
    const timer = setTimeout(() => {
      void expireSession();
    }, delay);

    return () => clearTimeout(timer);
  }, [accessTokenExpiresAtMs, expireSession]);

  const signInPrimary = useCallback(
    async (input: LoginPrimaryInput) => {
      const response = await loginPrimaryRequest(input);
      return applySession(
        response.data.tokens.accessToken,
        response.data.user,
        response.data.tokens.expiresInSeconds,
      );
    },
    [applySession],
  );

  const signIn = useCallback(
    async (input: LoginInput) => {
      const response = await loginRequest(input);
      return applySession(
        response.data.tokens.accessToken,
        response.data.user,
        response.data.tokens.expiresInSeconds,
        input.rememberMe !== false,
      );
    },
    [applySession],
  );

  const signInSecondary = useCallback(
    async (input: LoginSecondaryInput) => {
      const response = await loginSecondaryRequest(input);
      return applySession(
        response.data.tokens.accessToken,
        response.data.user,
        response.data.tokens.expiresInSeconds,
      );
    },
    [applySession],
  );

  const signInAdmin = useCallback(
    async (input: LoginAdminInput) => {
      const response = await loginAdminRequest(input);
      return applySession(
        response.data.tokens.accessToken,
        response.data.user,
        response.data.tokens.expiresInSeconds,
      );
    },
    [applySession],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      role: user?.role ?? null,
      mustChangePassword: Boolean(user?.access?.mustChangePassword),
      sessionExpired,
      dismissSessionExpired: () => setSessionExpired(false),
      signInPrimary,
      signIn,
      signInSecondary,
      signInAdmin,
      signOut,
      refresh,
    }),
    [
      status,
      user,
      sessionExpired,
      signIn,
      signInPrimary,
      signInSecondary,
      signInAdmin,
      signOut,
      refresh,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return context;
}

/** The home route for a role, used by guards and post-login navigation. */
export function homeRouteForRole(role: UserRole) {
  if (role === "admin") return "/admin";
  if (role === "primary") return "/primary";
  return "/secondary";
}
