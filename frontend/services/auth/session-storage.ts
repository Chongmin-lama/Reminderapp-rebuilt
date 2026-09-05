import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const ACCESS_TOKEN_KEY = "carecheck.accessToken";
let memoryAccessToken: string | null = null;

export async function saveAccessToken(token: string, rememberMe = true) {
  memoryAccessToken = token;
  if (Platform.OS !== "web") {
    if (rememberMe) {
      await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    }
  }
}

export async function getAccessToken() {
  if (memoryAccessToken) return memoryAccessToken;
  if (Platform.OS === "web") return null;

  memoryAccessToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  return memoryAccessToken;
}

export async function clearAccessToken() {
  memoryAccessToken = null;
  if (Platform.OS !== "web") {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  }
}
