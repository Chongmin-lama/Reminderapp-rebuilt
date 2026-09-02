import { useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { useCallback, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  primaryColors,
} from "@/components/primary/primary-ui";
import { ApiClientError } from "@/services/api/client";
import { listConnections, resetSecondaryPassword } from "@/services/api/care-connections";
import { useApiResource } from "@/hooks/use-api-resource";

/**
 * Sign-in details for a care receiver.
 *
 * The previous version let a caregiver type and "save" a password locally,
 * which was misleading in two ways: nothing was saved, and it implied the
 * caregiver holds the person's credential. A stored password is a bcrypt hash
 * and cannot be displayed, so this screen shows the username and offers a
 * RESET — the only honest operation available.
 *
 * Reset requires the `manageCredentials` permission, which the care receiver
 * grants. If they have not, the API refuses and the reason is shown here.
 */

/** Readable temporary password: the caregiver has to relay this by voice. */
function generateTemporaryPassword() {
  const words = ["Sun", "Rain", "Blue", "Green", "River", "Tree", "Cloud", "Star"];
  const word = words[Math.floor(Math.random() * words.length)];
  return `${word}${Math.floor(1000 + Math.random() * 9000)}`;
}

export default function SecondaryLoginDetailsScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();

  const [issuedPassword, setIssuedPassword] = useState("");
  const [isResetting, setIsResetting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [copied, setCopied] = useState(false);

  const loader = useCallback(async () => {
    const connections = (await listConnections()).data.connections;
    return (
      connections.find((item) =>
        id ? item.secondaryUser?.id === id || item.id === id : true
      ) || null
    );
  }, [id]);

  const { data: connection, isLoading, error, reload } = useApiResource(loader);

  const handleReset = () => {
    if (!connection) return;

    Alert.alert(
      "Reset their password?",
      `${connection.secondaryUser?.fullName ?? "They"} will be signed out and will need the new password to get back in.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            setIsResetting(true);
            setActionError("");

            try {
              const temporary = generateTemporaryPassword();
              const response = await resetSecondaryPassword(connection.id, temporary);
              setIssuedPassword(response.data.temporaryPassword);
              await reload();
            } catch (caught) {
              setActionError(
                caught instanceof ApiClientError
                  ? caught.message
                  : "The password could not be reset."
              );
            } finally {
              setIsResetting(false);
            }
          },
        },
      ]
    );
  };

  const copyPassword = async () => {
    await Clipboard.setStringAsync(issuedPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <SafeAreaView className="flex-1 bg-brand-background" edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <PrimaryHeader
          eyebrow="SIGN-IN DETAILS"
          title={connection?.secondaryUser?.fullName || "Sign-in details"}
          subtitle="How they get into the app."
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading their details…" />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !connection ? (
          <EmptyState title="Not found" message="That connection is no longer available." />
        ) : (
          <>
            <PrimaryCard>
              <Text className="text-xs font-bold uppercase tracking-[1px] text-[#687572]">
                Username
              </Text>
              <Text className="mt-1 text-xl font-bold text-brand-text">
                {connection.secondaryUser?.username || "—"}
              </Text>

              <View className="my-4 h-px bg-slate-100" />

              <Text className="text-xs font-bold uppercase tracking-[1px] text-[#687572]">
                Password
              </Text>
              <Text className="mt-1 text-base leading-6 text-[#4E5668]">
                Their password is stored securely and cannot be shown, not even to you. If they are
                locked out, issue a new temporary one.
              </Text>

              {connection.secondaryUser?.mustChangePassword ? (
                <Text className="mt-2 text-sm font-semibold text-brand-blue">
                  They have a temporary password and have not chosen their own yet.
                </Text>
              ) : null}
            </PrimaryCard>

            {issuedPassword ? (
              <PrimaryCard className="border-brand-success">
                <Text className="text-xs font-bold uppercase tracking-[1px] text-brand-success">
                  New temporary password
                </Text>
                <Text className="mt-1 text-2xl font-bold tracking-wider text-brand-text">
                  {issuedPassword}
                </Text>
                <PrimaryButton
                  label={copied ? "Copied" : "Copy password"}
                  icon={copied ? "checkmark-circle" : "save-outline"}
                  variant="secondary"
                  onPress={copyPassword}
                />
                <Text className="mt-3 text-xs leading-4 text-[#687572]">
                  Give this to them now. It will not be shown again, and they will be asked to
                  choose their own password when they sign in.
                </Text>
              </PrimaryCard>
            ) : null}

            {actionError ? (
              <View className="rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
                <Text className="text-sm font-semibold text-brand-error">{actionError}</Text>
              </View>
            ) : null}

            {connection.permissions.manageCredentials ? (
              <PrimaryButton
                label="Issue a new temporary password"
                icon="key-outline"
                variant="danger"
                onPress={handleReset}
                busy={isResetting}
              />
            ) : (
              <View className="flex-row gap-2 rounded-2xl bg-brand-aqua/40 p-4">
                <AppIcon name="lock-closed" size={18} color={primaryColors.navy} />
                <Text className="flex-1 text-sm leading-5 text-[#4E5668]">
                  They have not given you permission to reset their password. They can turn this on
                  from their own privacy settings.
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
