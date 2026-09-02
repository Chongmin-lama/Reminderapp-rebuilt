import { useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { ErrorState, LoadingState } from "@/components/data-states";
import {
  AdminButton,
  AdminCard,
  AdminHeader,
  AdminPill,
  AdminSectionTitle,
  adminColors,
} from "@/components/admin/admin-ui";
import { ApiClientError } from "@/services/api/client";
import { fetchAdminUserDetail, updateAdminUserStatus } from "@/services/api/admin";
import { useApiResource } from "@/hooks/use-api-resource";

/**
 * Account detail for an administrator.
 *
 * Shows account metadata and activity COUNTS. It does not show, and the API
 * does not return, anything the person has written: check-in answers,
 * reflections, task notes and notification bodies are all outside admin scope.
 * The privacy note rendered at the bottom comes from the server, so the screen
 * cannot claim broader access than the API grants.
 */

const STATUS_LABELS: Record<string, string> = {
  active: "Active",
  suspended: "Suspended",
  login_disabled: "Login disabled",
  deletion_requested: "Pending deletion",
  deleted: "Deleted",
};

function formatDate(value?: string) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between border-b border-slate-100 py-3">
      <Text className="text-sm text-[#687572]">{label}</Text>
      <Text className="text-sm font-semibold text-brand-text">{value}</Text>
    </View>
  );
}

export default function AdminUserDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [isUpdating, setIsUpdating] = useState(false);
  const [actionError, setActionError] = useState("");

  const loader = useCallback(async () => (await fetchAdminUserDetail(id)).data, [id]);
  const { data, isLoading, error, reload } = useApiResource(loader);

  const changeStatus = async (status: string, confirmMessage: string) => {
    Alert.alert("Confirm", confirmMessage, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Confirm",
        style: status === "active" ? "default" : "destructive",
        onPress: async () => {
          setIsUpdating(true);
          setActionError("");

          try {
            await updateAdminUserStatus(id, status);
            await reload();
          } catch (caught) {
            setActionError(
              caught instanceof ApiClientError
                ? caught.message
                : "The account could not be updated."
            );
          } finally {
            setIsUpdating(false);
          }
        },
      },
    ]);
  };

  const user = data?.user;

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <AdminHeader
          eyebrow="ACCOUNT"
          title={user?.fullName || "Account"}
          subtitle={user ? STATUS_LABELS[user.status] || user.status : undefined}
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading account…" />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data || !user ? null : (
          <>
            <AdminCard>
              <View className="mb-2 flex-row gap-2">
                <AdminPill
                  label={user.role === "primary" ? "Caregiver" : user.role === "secondary" ? "Care receiver" : "Admin"}
                  tone="info"
                />
                <AdminPill
                  label={STATUS_LABELS[user.status] || user.status}
                  tone={user.status === "active" ? "success" : "error"}
                />
                {user.isLockedOut ? <AdminPill label="Locked out" tone="warning" /> : null}
              </View>

              <Row label="Email" value={user.email || "—"} />
              <Row label="Phone" value={user.phone || "—"} />
              <Row label="Username" value={user.username || "—"} />
              <Row label="Timezone" value={user.timezone || "—"} />
              <Row label="Registered" value={formatDate(user.createdAt)} />
              <Row label="Last sign-in" value={formatDate(user.lastLoginAt)} />
              <Row label="Failed sign-ins" value={String(user.failedLoginAttempts)} />
            </AdminCard>

            <AdminSectionTitle title="Usage" />
            <AdminCard>
              <Row
                label="Connections as caregiver"
                value={String(data.usage.connectionsAsCaregiver)}
              />
              <Row
                label="Connections as care receiver"
                value={String(data.usage.connectionsAsCareReceiver)}
              />
              <Row
                label={user.role === "secondary" ? "Task occurrences" : "Tasks created"}
                value={String(data.usage.taskCount)}
              />
              {user.role === "secondary" ? (
                <Row label="Check-ins recorded" value={String(data.usage.checkInCount)} />
              ) : null}
            </AdminCard>

            {data.recentActivity.length ? (
              <>
                <AdminSectionTitle title="Recent account activity" />
                <AdminCard>
                  {data.recentActivity.map((entry, index) => (
                    <View
                      key={`${entry.action}-${index}`}
                      className="flex-row items-center justify-between border-b border-slate-100 py-3"
                    >
                      <View className="flex-1">
                        <Text className="text-sm font-semibold text-brand-text">
                          {entry.action}
                        </Text>
                        <Text className="text-xs text-[#687572]">
                          {new Date(entry.occurredAt).toLocaleString()}
                        </Text>
                      </View>
                      <AdminPill
                        label={entry.result}
                        tone={entry.result === "success" ? "success" : "error"}
                      />
                    </View>
                  ))}
                </AdminCard>
              </>
            ) : null}

            {actionError ? (
              <View className="mb-3 rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
                <Text className="text-sm font-semibold text-brand-error">{actionError}</Text>
              </View>
            ) : null}

            <AdminSectionTitle title="Account actions" />
            {user.status === "active" ? (
              <>
                <AdminButton
                  label="Suspend account"
                  variant="danger"
                  onPress={() =>
                    changeStatus(
                      "suspended",
                      "Suspending this account signs them out immediately and blocks sign-in."
                    )
                  }
                />
                <View className="h-2" />
                <AdminButton
                  label="Disable sign-in only"
                  variant="secondary"
                  onPress={() =>
                    changeStatus(
                      "login_disabled",
                      "This blocks new sign-ins but keeps the account otherwise intact."
                    )
                  }
                />
              </>
            ) : (
              <AdminButton
                label="Restore account"
                onPress={() => changeStatus("active", "This restores normal access to the account.")}
              />
            )}

            <View className="mt-4 flex-row gap-2 rounded-xl bg-brand-aqua/40 p-4">
              <AppIcon name="lock-closed" size={16} color={adminColors.navy} />
              <Text className="flex-1 text-xs leading-4 text-[#4E5668]">{data.privacyNote}</Text>
            </View>

            {isUpdating ? (
              <Text className="mt-3 text-center text-sm text-[#687572]">Updating…</Text>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
