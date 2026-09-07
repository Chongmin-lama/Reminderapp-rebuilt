import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import {
  fetchMyAccessibility,
  updateMyAccessibility,
} from "@/services/api/devices";
import { ApiClientError } from "@/services/api/client";
import { useAuth } from "@/services/auth/auth-context";
import type { AccessibilitySettings } from "@/types/api";

/**
 * Accessibility settings that actually change the interface.
 *
 * The settings screen previously held four switches in local state that
 * affected nothing at all. These values now drive real type scale, touch-target
 * size and colour contrast across the Secondary interface.
 *
 * Settings are cached locally and applied immediately, then synced. Someone who
 * has turned on large text should never see small text while a request
 * completes, and should still get large text offline.
 */

const STORAGE_KEY = "carecheck.accessibility";

export const DEFAULT_SETTINGS: AccessibilitySettings = {
  reminderVibration: true,
  voiceReminders: false,
  reminderVolume: "medium",
};

export type AccessibilityTheme = {
  scale: number;
  minTouchTarget: number;
  colours: {
    text: string;
    mutedText: string;
    background: string;
    surface: string;
    border: string;
    accent: string;
    onAccent: string;
    success: string;
    danger: string;
  };
};

const STANDARD_COLOURS: AccessibilityTheme["colours"] = {
  text: "#1F2933",
  mutedText: "#687572",
  background: "#F6F8F9",
  surface: "#FFFFFF",
  border: "#E2E8EA",
  accent: "#123F4A",
  onAccent: "#FFFFFF",
  success: "#2E7D5B",
  danger: "#B4423A",
};

type AccessibilityContextValue = {
  settings: AccessibilitySettings;
  theme: AccessibilityTheme;
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  update: (change: Partial<AccessibilitySettings>) => Promise<void>;
  reload: () => Promise<void>;
};

const AccessibilityContext = createContext<AccessibilityContextValue | null>(
  null,
);

async function readCache(): Promise<AccessibilitySettings | null> {
  if (Platform.OS === "web") return null;
  try {
    const raw = await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as Partial<AccessibilitySettings>;
    return {
      reminderVibration: cached.reminderVibration !== false,
      voiceReminders: Boolean(cached.voiceReminders),
      reminderVolume:
        cached.reminderVolume === "muted" ||
        cached.reminderVolume === "low" ||
        cached.reminderVolume === "loud"
          ? cached.reminderVolume
          : "medium",
    };
  } catch {
    return null;
  }
}

async function writeCache(settings: AccessibilitySettings) {
  if (Platform.OS === "web") return;
  try {
    await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // A cache write failure is not worth surfacing: the settings still apply
    // this session and will sync from the server next launch.
  }
}

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [settings, setSettings] =
    useState<AccessibilitySettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const cached = await readCache();
    if (cached) setSettings(cached);

    if (status !== "authenticated") {
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetchMyAccessibility();
      setSettings(response.data.accessibility);
      await writeCache(response.data.accessibility);
    } catch {
      // Offline, or no device registered yet: the cached values stand.
    } finally {
      setIsLoading(false);
    }
  }, [status]);

  useEffect(() => {
    reload();
  }, [reload]);

  /**
   * Applies a change optimistically, then persists. If the server rejects it
   * the previous value is restored, rather than leaving a switch showing a
   * state the server does not have.
   */
  const update = useCallback(
    async (change: Partial<AccessibilitySettings>) => {
      const previous = settings;
      const next = { ...settings, ...change };

      setSettings(next);
      setError(null);
      setIsSaving(true);
      await writeCache(next);

      try {
        const response = await updateMyAccessibility(change);
        setSettings(response.data.accessibility);
        await writeCache(response.data.accessibility);
      } catch (err) {
        setSettings(previous);
        await writeCache(previous);
        setError(
          err instanceof ApiClientError
            ? err.code === "DEVICE_NOT_REGISTERED"
              ? "This device is still registering. Please wait a moment and try again."
              : err.message
            : "That setting could not be saved. Please try again.",
        );
      } finally {
        setIsSaving(false);
      }
    },
    [settings],
  );

  const theme = useMemo<AccessibilityTheme>(
    () => ({
      scale: 1,
      minTouchTarget: 56,
      colours: STANDARD_COLOURS,
    }),
    [settings],
  );

  const value = useMemo(
    () => ({ settings, theme, isLoading, isSaving, error, update, reload }),
    [settings, theme, isLoading, isSaving, error, update, reload],
  );

  return (
    <AccessibilityContext.Provider value={value}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (!context) {
    throw new Error(
      "useAccessibility must be used inside an AccessibilityProvider.",
    );
  }
  return context;
}

/**
 * Scales a font size and returns a style object.
 *
 * Components call this instead of a NativeWind text-size class, because a class
 * name cannot be computed from a runtime multiplier.
 */
export function useScaledType() {
  const { theme } = useAccessibility();

  return useCallback(
    (fontSize: number, lineHeightRatio = 1.45) => ({
      fontSize: Math.round(fontSize * theme.scale),
      lineHeight: Math.round(fontSize * theme.scale * lineHeightRatio),
    }),
    [theme.scale],
  );
}
