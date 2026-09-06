import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";

import { AppIcon } from "@/components/app-icon";
import {
  AdminButton,
  AdminCard,
  AdminHeader,
  AdminPill,
  AdminScreen,
  AdminSectionTitle,
  adminColors,
} from "@/components/admin/admin-ui";
import { fetchAdminSystemSettings } from "@/services/api/admin";

const templates = [
  {
    id: "task-reminder",
    name: "Task reminder",
    audience: "Care Receiver",
    title: "A task is coming up",
    body: "{{task_title}} is due at {{due_time}}.",
  },
  {
    id: "missed-task",
    name: "Missed-task alert",
    audience: "Care Taker",
    title: "A task needs attention",
    body: "{{secondary_name}} has not completed {{task_title}}.",
  },
  {
    id: "check-in",
    name: "Daily check-in",
    audience: "Care Receiver",
    title: "Time for your daily check-in",
    body: "Take a moment to tell us how your day is going.",
  },
  {
    id: "missed-check-in",
    name: "Missed check-in",
    audience: "Care Taker",
    title: "A check-in is overdue",
    body: "{{secondary_name}} has not completed today's check-in.",
  },
  {
    id: "access-reset",
    name: "Access reset",
    audience: "Account owner",
    title: "Your account access was reset",
    body: "Sign in again and create new secure credentials.",
  },
  {
    id: "maintenance",
    name: "Maintenance notice",
    audience: "All users",
    title: "Scheduled maintenance",
    body: "The service will be unavailable from {{start_time}} to {{end_time}}.",
  },
];

export default function NotificationTemplatesScreen() {
  const [selectedId, setSelectedId] = useState(templates[0].id);
  const selected = useMemo(
    () =>
      templates.find((template) => template.id === selectedId) ?? templates[0],
    [selectedId],
  );
  const [title, setTitle] = useState(selected.title);
  const [body, setBody] = useState(selected.body);

  useEffect(() => {
    fetchAdminSystemSettings()
      .then(({ data }) => {
        const serverTemplates = data.settings.notificationTemplates;
        const bodyById: Record<string, string | undefined> = {
          "task-reminder": serverTemplates?.taskReminder,
          "missed-task": serverTemplates?.missedTask,
          "missed-check-in": serverTemplates?.missedCheckIn,
        };
        const serverBody = bodyById[selectedId];
        if (serverBody) setBody(serverBody);
      })
      .catch(() => {
        // Keep the built-in preview when system settings cannot be loaded.
      });
  }, [selectedId]);

  const chooseTemplate = (id: string) => {
    const next =
      templates.find((template) => template.id === id) ?? templates[0];
    setSelectedId(next.id);
    setTitle(next.title);
    setBody(next.body);
  };

  return (
    <AdminScreen>
      <AdminHeader
        eyebrow="SYSTEM SETTINGS"
        title="Notification templates"
        subtitle="Keep messages short, clear, and free of sensitive details."
        showBack
      />

      <AdminSectionTitle title="Choose a template" />
      <View className="mb-4 flex-row flex-wrap gap-2">
        {templates.map((template) => (
          <Pressable
            key={template.id}
            onPress={() => chooseTemplate(template.id)}
            className={`min-h-12 justify-center rounded-xl border px-4 ${selectedId === template.id ? "border-brand-navy bg-brand-navy" : "border-slate-200 bg-white"}`}
          >
            <Text
              className={`text-sm font-semibold ${selectedId === template.id ? "text-white" : "text-brand-text"}`}
            >
              {template.name}
            </Text>
          </Pressable>
        ))}
      </View>

      <AdminCard>
        <View className="mb-4 flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <Text className="text-xl font-semibold text-brand-text">
              {selected.name}
            </Text>
            <Text className="mt-1 text-sm text-[#687572]">Recipient group</Text>
          </View>
          <AdminPill label={selected.audience} tone="info" />
        </View>

        <Text className="mb-2 text-sm font-semibold text-brand-text">
          Notification title
        </Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          maxLength={80}
          className="mb-4 min-h-14 rounded-xl border border-slate-200 px-4 py-3 text-base text-brand-text"
        />

        <View className="mb-2 flex-row items-center justify-between">
          <Text className="text-sm font-semibold text-brand-text">Message</Text>
          <Text className="text-xs text-[#687572]">{body.length}/240</Text>
        </View>
        <TextInput
          value={body}
          onChangeText={setBody}
          maxLength={240}
          multiline
          textAlignVertical="top"
          className="min-h-32 rounded-xl border border-slate-200 px-4 py-3 text-base leading-6 text-brand-text"
        />

        <View className="mt-4 flex-row items-start gap-2 rounded-xl bg-brand-aqua p-3">
          <AppIcon
            name="information-circle-outline"
            size={19}
            color={adminColors.navy}
          />
          <Text className="flex-1 text-sm leading-5 text-brand-text">
            Placeholders inside double braces are replaced when a notification
            is sent. Do not add passwords, OTPs, or private check-in content.
          </Text>
        </View>
      </AdminCard>

      <AdminButton
        label="Templates are read-only"
        icon="save-outline"
        disabled={true}
        onPress={() => {}}
      />
      <View className="mt-2 rounded-xl bg-blue-50 p-3">
        <Text className="text-center text-sm leading-5 text-brand-navy">
          Notification templates are stored in system settings. Editing them from the app is not available.
        </Text>
      </View>
      <View className="mt-3">
        <AdminButton
          label="Send preview"
          icon="send-outline"
          variant="secondary"
          onPress={() =>
            Alert.alert(
              "Not available yet",
              "Sending a test notification is not implemented.",
            )
          }
        />
      </View>
    </AdminScreen>
  );
}
