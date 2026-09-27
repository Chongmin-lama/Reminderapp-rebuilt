import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const ACCESS_TOKEN_KEY = "carecheck.accessToken";
let memoryAccessToken: string | null = null;

function readStoredToken(): string | null {
  if (Platform.OS !== "web") return null;
  try {
    return typeof window === "undefined"
      ? null
      : window.localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveAccessToken(token: string, rememberMe = true) {
  memoryAccessToken = token;
  if (Platform.OS !== "web") {
    if (rememberMe) {
      await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    }
  } else {
    try {
      window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
    } catch {
      // localStorage can be unavailable (private mode / sandboxed iframe);
      // the in-memory token keeps this session working either way.
    }
  }
}

export async function getAccessToken() {
  if (memoryAccessToken) return memoryAccessToken;
  if (Platform.OS === "web") {
    memoryAccessToken = readStoredToken();
    return memoryAccessToken;
  }

  memoryAccessToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  return memoryAccessToken;
}

export async function clearAccessToken() {
  memoryAccessToken = null;
  if (Platform.OS !== "web") {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  } else {
    try {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    } catch {
      // Ignore; nothing else to clean up when storage is unavailable.
    }
  }
}
