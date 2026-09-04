import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import {
  AdminFilterChip,
  AdminHeader,
  AdminListRow,
  AdminPill,
  AdminSearchField,
  adminColors,
} from "@/components/admin/admin-ui";
import { fetchAdminUsers } from "@/services/api/admin";
import { useApiResource } from "@/hooks/use-api-resource";
import type { AdminUser } from "@/types/api";

/**
 * User directory.
 *
 * Replaced the 285-line `adminUsers` fixture. Search and filtering happen
 * server-side, so the list reflects the database rather than a subset shipped
 * in the app bundle.
 */

const ROLE_FILTERS: [string, string][] = [
  ["", "All"],
  ["primary", "Caregivers"],
  ["secondary", "Care receivers"],
  ["admin", "Admins"],
];

const STATUS_FILTERS: [string, string][] = [
  ["active", "Active"],
  ["inactive", "Inactive"],
];

const STATUS_LABELS: Record<string, string> = {
  active: "Active",
  suspended: "Suspended",
  login_disabled: "Login disabled",
  deletion_requested: "Pending deletion",
  deleted: "Deleted",
};

function toneFor(status: string) {
  if (status === "active") return "success" as const;
  if (status === "suspended" || status === "deleted") return "error" as const;
  return "warning" as const;
}

function lastSeen(user: AdminUser) {
  if (!user.lastLoginAt) return "Never signed in";
  const days = Math.floor(
    (Date.now() - new Date(user.lastLoginAt).getTime()) / 86400000,
  );
  if (days === 0) return "Signed in today";
  if (days === 1) return "Signed in yesterday";
  return `Signed in ${days} days ago`;
}

export default function AdminUsersScreen() {
  // Filters can arrive as query params from the redirecting shortcut screens.
  const params = useLocalSearchParams<{ role?: string; status?: string }>();

  const [role, setRole] = useState(params.role || "");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(params.status || "");

  const loader = useCallback(
    async () =>
      (
        await fetchAdminUsers({
          role: role || undefined,
          status,
          search,
          limit: 50,
        })
      ).data,
    [role, status, search],
  );

  const { data, isLoading, isRefreshing, error, reload, refresh } =
    useApiResource(loader);

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            tintColor={adminColors.navy}
          />
        }
      >
        <AdminHeader
          eyebrow="ACCOUNTS"
          title="Users"
          subtitle={
            data
              ? `${data.total} account${data.total === 1 ? "" : "s"}`
              : undefined
          }
        />

        <AdminSearchField
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name, email, phone or username"
        />

        <View className="mb-4 mt-3 flex-row flex-wrap gap-2">
          {ROLE_FILTERS.map(([value, label]) => (
            <AdminFilterChip
              key={label}
              label={label}
              selected={role === value}
              onPress={() => setRole(value)}
            />
          ))}
        </View>

        <View className="mb-4 flex-row flex-wrap gap-2">
          {STATUS_FILTERS.map(([value, label]) => (
            <AdminFilterChip
              key={label}
              label={label}
              selected={status === value}
              onPress={() => setStatus(value)}
            />
          ))}
        </View>

        {isLoading ? (
          <LoadingState message="Loading accounts…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data?.users.length ? (
          <EmptyState
            icon="people-outline"
            title="No accounts found"
            message={
              search
                ? "Try a different search."
                : "No accounts match this filter."
            }
          />
        ) : (
          data.users.map((user) => (
            <AdminListRow
              key={user.id}
              icon={
                user.role === "secondary"
                  ? "person-outline"
                  : "person-circle-outline"
              }
              tone={toneFor(user.status)}
              title={user.fullName || "Unnamed account"}
              subtitle={user.email || user.phone || user.username}
              detail={lastSeen(user)}
              onPress={() => router.push(`/admin/user/${user.id}` as never)}
              right={
                <View className="items-end gap-1">
                  <AdminPill
                    label={STATUS_LABELS[user.status] || user.status}
                    tone={toneFor(user.status)}
                  />
                  {user.isLockedOut ? (
                    <AdminPill label="Locked out" tone="warning" />
                  ) : null}
                </View>
              }
            />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
