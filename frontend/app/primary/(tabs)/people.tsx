import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  primaryColors,
} from "@/components/primary/primary-ui";
import { ChoiceChip } from "@/components/secondary-ui";
import { listConnections } from "@/services/api/care-connections";
import { useApiResource } from "@/hooks/use-api-resource";
import type { CareConnection } from "@/types/api";

/**
 * The caregiver's care network.
 *
 * Replaced a hardcoded `SupportedPerson` array. Shows the real connections,
 * including any where this caregiver is a SUPPORTER rather than the owner —
 * the collaborative-care case the Investigation Report identifies as gap 2.
 */

type Filter = "all" | "active" | "paused";

function initialsOf(name?: string) {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function minuteToTime(minute?: number) {
  if (minute === undefined) return null;
  const hours24 = Math.floor(minute / 60);
  const minutes = minute % 60;
  const suffix = hours24 < 12 ? "AM" : "PM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

function PersonRow({ connection }: { connection: CareConnection }) {
  const person = connection.secondaryUser;
  const isSupporter = connection.careRole === "supporter";
  const paused = connection.status === "paused";

  const checkInTime = minuteToTime(connection.checkInSchedule?.timeMinute);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${person?.fullName ?? "care receiver"}`}
      onPress={() => router.push(`/primary/person/${person?.id}` as never)}
      className="active:opacity-80"
    >
      <PrimaryCard>
        <View className="flex-row items-center gap-3">
          <View
            className={`h-12 w-12 items-center justify-center rounded-full ${
              paused ? "bg-slate-200" : "bg-brand-aqua"
            }`}
          >
            <Text className="text-base font-bold text-brand-navy">
              {initialsOf(person?.fullName)}
            </Text>
          </View>

          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="text-base font-semibold text-brand-text">{person?.fullName}</Text>
              {isSupporter ? (
                <View className="rounded-full bg-brand-blue/15 px-2 py-0.5">
                  <Text className="text-[10px] font-bold uppercase text-brand-blue">
                    Supporting
                  </Text>
                </View>
              ) : null}
            </View>

            <Text className="mt-0.5 text-sm text-[#4E5668]">
              {connection.relationshipLabel}
              {checkInTime ? ` · Checks in at ${checkInTime}` : ""}
            </Text>

            {paused ? (
              <Text className="mt-1 text-xs font-semibold text-brand-warning">
                Connection paused
              </Text>
            ) : person?.mustChangePassword ? (
              <Text className="mt-1 text-xs font-semibold text-brand-blue">
                Has not signed in yet
              </Text>
            ) : null}
          </View>

          <AppIcon name="chevron-forward" size={21} color={primaryColors.navy} />
        </View>

        {/* Being connected does not mean seeing everything: what this caregiver
            can actually view is shown plainly rather than assumed. */}
        <View className="mt-3 flex-row flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          {[
            ["Tasks", connection.permissions.viewTaskStatus],
            ["Check-ins", connection.permissions.viewCheckInSummary],
            ["Notes", connection.permissions.viewCompletionNotes],
            ["Photos", connection.permissions.viewCompletionImages],
          ].map(([label, granted]) => (
            <View
              key={String(label)}
              className={`rounded-full px-2 py-1 ${granted ? "bg-brand-success/12" : "bg-slate-100"}`}
            >
              <Text
                className={`text-[10px] font-semibold ${
                  granted ? "text-brand-success" : "text-[#8A9199]"
                }`}
              >
                {granted ? "" : "No "}
                {String(label)}
              </Text>
            </View>
          ))}
        </View>
      </PrimaryCard>
    </Pressable>
  );
}

export default function PrimaryPeopleScreen() {
  const [filter, setFilter] = useState<Filter>("all");

  const loader = useCallback(async () => (await listConnections()).data, []);
  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

  const visible = useMemo(() => {
    const connections = data?.connections || [];
    if (filter === "all") return connections.filter((item) => item.status !== "revoked");
    return connections.filter((item) => item.status === filter);
  }, [data, filter]);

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
          eyebrow="CARE NETWORK"
          title="People you support"
          subtitle={data ? `${data.total} connection${data.total === 1 ? "" : "s"}` : undefined}
          actionIcon="add"
          onAction={() => router.push("/primary/add-secondary" as never)}
        />

        {isLoading ? (
          <LoadingState message="Loading your care network…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data?.connections.length ? (
          <EmptyState
            icon="person-add-outline"
            title="No one connected yet"
            message="Add the person you support to start assigning tasks and seeing their check-ins."
            action={
              <PrimaryButton
                label="Add a care receiver"
                icon="person-add-outline"
                onPress={() => router.push("/primary/add-secondary" as never)}
              />
            }
          />
        ) : (
          <>
            <View className="flex-row gap-2">
              {(
                [
                  ["all", "All"],
                  ["active", "Active"],
                  ["paused", "Paused"],
                ] as [Filter, string][]
              ).map(([value, label]) => (
                <View key={value} className="flex-1">
                  <ChoiceChip
                    label={label}
                    selected={filter === value}
                    onPress={() => setFilter(value)}
                  />
                </View>
              ))}
            </View>

            {visible.length ? (
              visible.map((connection) => (
                <PersonRow key={connection.id} connection={connection} />
              ))
            ) : (
              <EmptyState
                title="Nothing here"
                message={`No ${filter} connections.`}
              />
            )}

            <PrimaryButton
              label="Add another person"
              icon="person-add-outline"
              variant="secondary"
              onPress={() => router.push("/primary/add-secondary" as never)}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
