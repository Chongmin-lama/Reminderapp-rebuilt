import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import {
  AdminCard,
  AdminFilterChip,
  AdminHeader,
  AdminPill,
  adminColors,
} from "@/components/admin/admin-ui";
import { fetchAuditLog } from "@/services/api/admin";
import { useApiResource } from "@/hooks/use-api-resource";

/**
 * The system audit trail.
 *
 * Replaced a fixed activity fixture. Every row is a real audit entry. Note that
 * IPs are stored as an HMAC and metadata was scrubbed of sensitive keys when
 * written, so nothing here needs further redaction at render time.
 */

const RESULT_FILTERS: [string, string][] = [
  ["", "All"],
  ["success", "Successful"],
  ["denied", "Denied"],
  ["failed", "Failed"],
];

function describeAction(action: string) {
  const [group, verb] = action.split(".");
  const readable = (verb || "").replace(/_/g, " ");
  return `${readable.charAt(0).toUpperCase()}${readable.slice(1)} · ${group}`;
}

export default function AdminActivityScreen() {
  const [result, setResult] = useState("");

  const loader = useCallback(
    async () => (await fetchAuditLog({ result: result || undefined, limit: 100 })).data,
    [result]
  );

  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={adminColors.navy} />
        }
      >
        <AdminHeader
          eyebrow="AUDIT"
          title="System activity"
          subtitle={data ? `${data.total} recorded events` : undefined}
        />

        <View className="mb-4 flex-row flex-wrap gap-2">
          {RESULT_FILTERS.map(([value, label]) => (
            <AdminFilterChip
              key={label}
              label={label}
              selected={result === value}
              onPress={() => setResult(value)}
            />
          ))}
        </View>

        {isLoading ? (
          <LoadingState message="Loading the audit log…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data?.entries.length ? (
          <EmptyState
            icon="document-text-outline"
            title="No activity recorded"
            message="System events will appear here as they happen."
          />
        ) : (
          data.entries.map((entry) => (
            <AdminCard key={entry.id}>
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-brand-text">
                    {describeAction(entry.action)}
                  </Text>
                  <Text className="mt-1 text-xs text-[#687572]">
                    {entry.actorName || entry.actorRole} ·{" "}
                    {new Date(entry.occurredAt).toLocaleString()}
                  </Text>
                  {entry.targetType ? (
                    <Text className="mt-0.5 text-xs text-[#8A9199]">
                      Target: {entry.targetType}
                    </Text>
                  ) : null}
                </View>

                <AdminPill
                  label={entry.result}
                  tone={
                    entry.result === "success"
                      ? "success"
                      : entry.result === "denied"
                        ? "warning"
                        : "error"
                  }
                />
              </View>
            </AdminCard>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
