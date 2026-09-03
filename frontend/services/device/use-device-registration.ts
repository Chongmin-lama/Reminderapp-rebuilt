import { useEffect } from "react";
import * as Application from "expo-application";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { registerDevice } from "@/services/api/devices";
import { useAuth } from "@/services/auth/auth-context";

/**
 * Registers this installation once the user is signed in.
 *
 * A device row is what push notifications are addressed to and what
 * accessibility settings are stored against, so registration has to happen
 * before either can work. It runs once per session and fails quietly: a person
 * who cannot register should still be able to use the app.
 */

const INSTALLATION_KEY = "carecheck.installationId";

export async function getInstallationId(): Promise<string> {
  if (Platform.OS === "web") return "web-installation-placeholder";

  const stored = await SecureStore.getItemAsync(INSTALLATION_KEY);
  if (stored) return stored;

  // A locally generated id is used rather than a hardware identifier: the
  // report's privacy stance is to collect only what is required, and a random
  // per-install value is enough to address a device.
  const generated = `inst-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
  await SecureStore.setItemAsync(INSTALLATION_KEY, generated);
  return generated;
}

export function useDeviceRegistration() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== "authenticated") return;

    let cancelled = false;

    (async () => {
      try {
        const installationId = await getInstallationId();
        if (cancelled) return;

        await registerDevice({
          installationId,
          platform: Platform.OS === "ios" ? "ios" : "android",
          deviceName: Device.modelName || Device.deviceName || Application.applicationName || undefined,
          manufacturer: Device.manufacturer || undefined,
          modelName: Device.modelName || undefined,
          osName: Device.osName || Platform.OS,
          osVersion: Device.osVersion || undefined,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined,
          appVersion: Application.nativeApplicationVersion || undefined,
        });
      } catch {
        // Registration is best-effort. Losing it costs push notifications, not
        // access to the app.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [status]);
}
