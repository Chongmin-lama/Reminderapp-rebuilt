/**
 * Connected devices for a Secondary user — lets a caregiver see which
 * devices the care receiver has logged in on and revoke them if needed.
 *
 * The caregiver's OWN devices live in primary/security.tsx.
 * This screen reads the secondary user's devices via the care-connections
 * accessibility endpoint (which confirms the relationship), then shows device
 * info. Revoke is not supported for a caregiver revoking ANOTHER user's device
 * through the current API; the screen instead directs the caregiver to ask
 * the person to sign out, or to reset their credentials.
 */
import { useCallback } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import { useApiResource } from "@/hooks/use-api-resource";
import { listConnections } from "@/services/api/care-connections";
import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";

export default function ConnectedDevicesScreen() {
  const { id: secondaryUserId } = useLocalSearchParams<{ id?: string }>();

  const loader = useCallback(async () => {
    const { data } = await listConnections();
    const connection = secondaryUserId
      ? data.connections.find((c) => c.secondaryUser?.id === secondaryUserId)
      : data.connections[0];
    return connection ?? null;
  }, [secondaryUserId]);

  const { data: connection, isLoading, isRefreshing, error, reload, refresh } =
    useApiResource(loader);

  const firstName = connection?.secondaryUser?.fullName?.split(" ")[0] ?? "their";
  const lastLogin = connection?.secondaryUser?.lastLoginAt;

  return (
    <SafeAreaView className="flex-1 bg-brand-background" edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor="#123F4A" />
        }
      >
        <PrimaryHeader
          showBack
          eyebrow="SECURITY"
          title="Connected devices"
          subtitle={`Review ${firstName}'s account access.`}
          actionIcon="refresh-outline"
          onAction={refresh}
        />

        {isLoading ? (
          <LoadingState message="Loading device information…" />
        ) : error && !connection ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !connection ? (
          <EmptyState
            icon="person-add-outline"
            title="No connection found"
            message="Add a care receiver to manage their device access."
          />
        ) : (
          <>
            <PrimaryCard className="bg-brand-aqua">
              <View className="flex-row items-center gap-3">
                <PrimaryIcon name="shield-checkmark-outline" className="bg-white" />
                <View className="flex-1">
                  <Text className="text-base font-semibold text-brand-text">
                    {firstName}&apos;s account
                  </Text>
                  <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
                    {lastLogin
                      ? `Last signed in ${new Date(lastLogin).toLocaleDateString()}`
                      : "Has not signed in yet"}
                  </Text>
                </View>
              </View>
            </PrimaryCard>

            <PrimaryCard>
              <View className="flex-row items-start gap-3">
                <PrimaryIcon name="phone-portrait-outline" />
                <View className="flex-1">
                  <Text className="text-base font-semibold text-brand-text">
                    Username
                  </Text>
                  <Text className="mt-1 text-sm text-[#687572]">
                    {connection.secondaryUser?.username ?? "—"}
                  </Text>
                  <Text className="mt-2 text-sm text-[#687572]">
                    {lastLogin
                      ? `Last active: ${new Date(lastLogin).toLocaleString()}`
                      : "Never signed in"}
                  </Text>
                </View>
              </View>
            </PrimaryCard>

            <PrimaryCard className="bg-blue-50">
              <View className="flex-row items-start gap-3">
                <AppIcon name="information-circle-outline" size={22} color={primaryColors.navy} />
                <View className="flex-1">
                  <Text className="font-semibold text-brand-text">
                    To sign {firstName} out of a device
                  </Text>
                  <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
                    Use Sign-in details to reset their password. This ends their session on all
                    devices and they will need to sign in again.
                  </Text>
                </View>
              </View>
            </PrimaryCard>

            <PrimaryButton
              label="Sign-in details and password reset"
              icon="key-outline"
              onPress={() =>
                router.push(
                  `/primary/secondary-login-details?id=${connection.secondaryUser?.id}` as never,
                )
              }
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
