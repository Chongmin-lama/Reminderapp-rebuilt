import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { fetchMyAccessibility, updateMyAccessibility } from "@/services/api/devices";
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
  largeText: false,
  largeButtons: false,
  highContrast: false,
  simpleNavigation: false,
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

/**
 * High-contrast palette.
 *
 * Pure black on pure white is the maximum 21:1 ratio. Muted grey is dropped
 * entirely: low-contrast "secondary" text is exactly what a user with reduced
 * vision cannot read, so in this mode there is no secondary text colour.
 */
const HIGH_CONTRAST_COLOURS: AccessibilityTheme["colours"] = {
  text: "#000000",
  mutedText: "#000000",
  background: "#FFFFFF",
  surface: "#FFFFFF",
  border: "#000000",
  accent: "#00303D",
  onAccent: "#FFFFFF",
  success: "#0B5C3F",
  danger: "#8C1D16",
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

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

async function readCache(): Promise<AccessibilitySettings | null> {
  if (Platform.OS === "web") return null;
  try {
    const raw = await SecureStore.getItemAsync(STORAGE_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : null;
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
  const [settings, setSettings] = useState<AccessibilitySettings>(DEFAULT_SETTINGS);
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
      } catch {
        setSettings(previous);
        await writeCache(previous);
        setError("That setting could not be saved. Please try again.");
      } finally {
        setIsSaving(false);
      }
    },
    [settings]
  );

  const theme = useMemo<AccessibilityTheme>(
    () => ({
      // Capped at 1.35: beyond that long labels wrap so badly on a small phone
      // that the screen becomes harder to read, not easier. Larger text is
      // paired with more generous spacing instead.
      scale: settings.largeText ? 1.35 : 1,
      minTouchTarget: settings.largeButtons ? 72 : 56,
      colours: settings.highContrast ? HIGH_CONTRAST_COLOURS : STANDARD_COLOURS,
    }),
    [settings]
  );

  const value = useMemo(
    () => ({ settings, theme, isLoading, isSaving, error, update, reload }),
    [settings, theme, isLoading, isSaving, error, update, reload]
  );

  return (
    <AccessibilityContext.Provider value={value}>{children}</AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (!context) {
    throw new Error("useAccessibility must be used inside an AccessibilityProvider.");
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
    [theme.scale]
  );
}
