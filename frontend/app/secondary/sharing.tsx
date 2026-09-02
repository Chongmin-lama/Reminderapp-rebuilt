import { useCallback, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import { SecondaryPageHeader } from "@/components/secondary-ui";
import { ApiClientError } from "@/services/api/client";
import {
  listConnections,
  updateConnectionStatus,
  updatePermissions,
} from "@/services/api/care-connections";
import {
  useAccessibility,
  useScaledType,
} from "@/services/accessibility/accessibility-context";
import { useApiResource } from "@/hooks/use-api-resource";
import type { CarePermissions } from "@/types/api";

/**
 * What the person chooses to share.
 *
 * The Investigation Report's survey found 42.4% of respondents would share only
 * SELECTED information with a specific family member — not everything, and not
 * nothing. That is why these are individual switches per caregiver rather than
 * one "connected" toggle.
 *
 * This screen is only reachable by the Secondary user, and the API refuses the
 * same call from a caregiver: a caregiver changing these would be granting
 * themselves access.
 *
 * Written in plain first-person language ("They can see...") because the person
 * making this decision needs to understand exactly what it means.
 */

const SHARING_OPTIONS: [keyof CarePermissions, string, string][] = [
  ["viewTaskStatus", "Whether I finished my tasks", "They can see which tasks I have done or missed."],
  ["viewCompletionNotes", "Notes I add to a task", "They can read short notes I write when finishing a task."],
  ["viewCompletionImages", "Photos I add to a task", "They can see any photo I take to show a task is done."],
  ["viewCheckInSummary", "My daily check-in answers", "They can see how I answered my daily check-in."],
  ["receiveMissedTaskAlerts", "Tell them if I miss a task", "They get a message when a task is not done in time."],
  ["receiveMissedCheckInAlerts", "Tell them if I miss a check-in", "They get a message if I have not checked in."],
  ["manageCredentials", "Let them reset my password", "They can give me a new password if I am locked out."],
  ["allowAdditionalCaregivers", "Let others help too", "Another family member can be added to support me."],
];

export default function SecondarySharingScreen() {
  const { theme } = useAccessibility();
  const type = useScaledType();

  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const loader = useCallback(async () => (await listConnections()).data, []);
  const { data, isLoading, isRefreshing, error, reload, refresh, setData } =
    useApiResource(loader);

  const toggle = async (
    relationshipId: string,
    key: keyof CarePermissions,
    nextValue: boolean
  ) => {
    setSavingKey(`${relationshipId}:${key}`);
    setActionError("");

    // Optimistic: the switch should respond to the tap, not to the network.
    if (data) {
      setData({
        ...data,
        connections: data.connections.map((item) =>
          item.id === relationshipId
            ? { ...item, permissions: { ...item.permissions, [key]: nextValue } }
            : item
        ),
      });
    }

    try {
      await updatePermissions(relationshipId, { [key]: nextValue });
    } catch (caught) {
      setActionError(
        caught instanceof ApiClientError ? caught.message : "That change could not be saved."
      );
      await reload();
    } finally {
      setSavingKey(null);
    }
  };

  const pauseConnection = (relationshipId: string, name: string) => {
    Alert.alert(
      "Pause sharing?",
      `${name} will stop seeing your activity until you turn this back on. They can still be your caregiver.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Pause",
          style: "destructive",
          onPress: async () => {
            try {
              await updateConnectionStatus(relationshipId, "paused");
              await reload();
            } catch {
              setActionError("That change could not be saved.");
            }
          },
        },
      ]
    );
  };

  const resumeConnection = async (relationshipId: string) => {
    try {
      await updateConnectionStatus(relationshipId, "active");
      await reload();
    } catch {
      setActionError("That change could not be saved.");
    }
  };

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: theme.colours.background }}
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            tintColor={theme.colours.accent}
          />
        }
      >
        <SecondaryPageHeader
          eyebrow="PRIVACY"
          title="What I share"
          subtitle="You choose what each person can see. You can change this at any time."
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading your settings…" size="large" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} size="large" />
        ) : !data?.connections.length ? (
          <EmptyState
            icon="people-outline"
            title="Nobody is connected"
            message="When someone supports you, you will be able to choose what they see."
            size="large"
          />
        ) : (
          <>
            {actionError ? (
              <View
                className="mb-4 rounded-2xl p-4"
                style={{
                  backgroundColor: `${theme.colours.danger}1A`,
                  borderColor: theme.colours.danger,
                  borderWidth: 1,
                }}
              >
                <Text className="font-semibold" style={{ ...type(15), color: theme.colours.danger }}>
                  {actionError}
                </Text>
              </View>
            ) : null}

            {data.connections.map((connection) => {
              const name = connection.counterpart?.fullName;
              const paused = connection.status === "paused";

              return (
                <View
                  key={connection.id}
                  className="mb-5 rounded-2xl p-5"
                  style={{
                    backgroundColor: theme.colours.surface,
                    borderColor: theme.colours.border,
                    borderWidth: 2,
                  }}
                >
                  <Text className="font-bold" style={{ ...type(20), color: theme.colours.text }}>
                    {name || "Someone who supports you"}
                  </Text>
                  <Text style={{ ...type(15), color: theme.colours.mutedText }}>
                    {connection.relationshipLabel}
                  </Text>
                  <Text className="mt-1" style={{ ...type(15), color: theme.colours.mutedText }}>
                    {paused
                      ? "Sharing is paused. They cannot see your activity."
                      : "They can see the things you have turned on below."}
                  </Text>

                  {!paused ? (
                    <View className="mt-4">
                      {SHARING_OPTIONS.map(([key, label, description]) => {
                        const value = Boolean(connection.permissions[key]);
                        const busy = savingKey === `${connection.id}:${key}`;

                        return (
                          <Pressable
                            key={key}
                            accessibilityRole="switch"
                            accessibilityLabel={label}
                            accessibilityHint={description}
                            accessibilityState={{ checked: value }}
                            onPress={() => toggle(connection.id, key, !value)}
                            disabled={busy}
                            className="flex-row items-center gap-3 py-4"
                            style={{
                              borderTopWidth: 1,
                              borderTopColor: theme.colours.border,
                              minHeight: theme.minTouchTarget,
                            }}
                          >
                            <View className="flex-1">
                              <Text
                                className="font-semibold"
                                style={{ ...type(17), color: theme.colours.text }}
                              >
                                {label}
                              </Text>
                              <Text
                                className="mt-0.5"
                                style={{ ...type(14), color: theme.colours.mutedText }}
                              >
                                {description}
                              </Text>
                            </View>

                            <Switch
                              value={value}
                              onValueChange={() => toggle(connection.id, key, !value)}
                              disabled={busy}
                              trackColor={{ true: theme.colours.accent, false: "#CBD5D8" }}
                              thumbColor={theme.colours.surface}
                            />
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      paused
                        ? resumeConnection(connection.id)
                        : pauseConnection(connection.id, name || "They")
                    }
                    className="mt-4 items-center justify-center rounded-2xl active:opacity-75"
                    style={{
                      minHeight: theme.minTouchTarget,
                      borderWidth: 2,
                      borderColor: paused ? theme.colours.accent : theme.colours.danger,
                      backgroundColor: paused ? theme.colours.accent : theme.colours.surface,
                    }}
                  >
                    <Text
                      className="font-bold"
                      style={{
                        ...type(16),
                        color: paused ? theme.colours.onAccent : theme.colours.danger,
                      }}
                    >
                      {paused ? "Start sharing again" : "Pause sharing"}
                    </Text>
                  </Pressable>
                </View>
              );
            })}

            <View
              className="flex-row gap-3 rounded-2xl p-4"
              style={{ backgroundColor: `${theme.colours.accent}14` }}
            >
              <AppIcon name="lock-closed" size={20} color={theme.colours.accent} />
              <Text className="flex-1" style={{ ...type(14), color: theme.colours.text }}>
                Notes you mark as private in your daily check-in are never shared, whatever these
                settings say.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
