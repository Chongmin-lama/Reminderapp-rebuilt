import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, Text, View } from "react-native";
import { Image } from "expo-image";

import { fileAuthHeaders, fileUrl } from "@/services/api/files";

/**
 * A completion photo viewed by the caregiver.
 *
 * Files are permission-protected, so the image is requested with the bearer
 * header rather than as a raw public URL. Tapping the thumbnail opens the photo
 * full-screen so the caregiver can actually verify what was uploaded, which
 * the upload pipeline already supports but no screen rendered until now.
 */

type CompletionPhotoSource = {
  uri: string;
  headers?: Record<string, string>;
};

export function CompletionPhoto({ assetId }: { assetId: string }) {
  const [source, setSource] = useState<CompletionPhotoSource | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fileAuthHeaders().then((authHeaders) => {
      if (!active) return;
      const headers: Record<string, string> = {};
      if (authHeaders.authorization) {
        headers.authorization = authHeaders.authorization;
      }
      setSource({
        uri: fileUrl(assetId),
        headers: Object.keys(headers).length > 0 ? headers : undefined,
      });
    });
    return () => {
      active = false;
    };
  }, [assetId]);

  if (!source) {
    return (
      <View className="h-20 w-28 items-center justify-center rounded-xl bg-slate-100">
        <ActivityIndicator size="small" color="#687572" />
      </View>
    );
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="View the completion photo"
        onPress={() => setOpen(true)}
        className="active:opacity-80"
      >
        <Image
          source={source}
          style={{ width: 112, height: 84, borderRadius: 12 }}
          contentFit="cover"
        />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View className="flex-1 items-center justify-center bg-black/90 px-4">
          <Image
            source={source}
            style={{ width: "100%", height: "70%" }}
            contentFit="contain"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close the photo"
            onPress={() => setOpen(false)}
            className="mt-6 min-h-12 rounded-2xl bg-white px-8 items-center justify-center"
          >
            <Text className="font-bold text-brand-navy">Close</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}