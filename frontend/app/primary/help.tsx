import { AppIcon } from "@/components/app-icon";
import { ApiClientError, requestJson } from "@/services/api/client";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import {
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
  type PrimaryIconName,
} from "@/components/primary/primary-ui";

type HelpCategory = "account" | "task_problem" | "notification_problem" | "other";

const CATEGORY_LABELS: Record<HelpCategory, string> = {
  account: "Account",
  task_problem: "Tasks",
  notification_problem: "Notifications",
  other: "Other",
};

const questions: {
  id: string;
  icon: PrimaryIconName;
  question: string;
  answer: string;
}[] = [
  {
    id: "task",
    icon: "add-circle-outline",
    question: "How do I create a task?",
    answer:
      "Open Tasks, choose Create task, then add the time, reminder and repeat options before saving.",
  },
  {
    id: "missed",
    icon: "alert-circle-outline",
    question: "When will I receive a missed-task alert?",
    answer:
      "You receive an alert as soon as the task's due time passes without it being completed. You can change alerts in Notification settings.",
  },
  {
    id: "password",
    icon: "key-outline",
    question: "How do I reset a care receiver's password?",
    answer:
      "Open People, select the person, and choose Login details. You can also begin a reset from Care connections.",
  },
  {
    id: "privacy",
    icon: "shield-checkmark-outline",
    question: "Can I read a private reflection?",
    answer:
      "No. A reflection is only visible to you when the person chooses to share it. Private reflections remain hidden.",
  },
];

export default function PrimaryHelpScreen() {
  const [openQuestion, setOpenQuestion] = useState<string | null>("task");
  const [category, setCategory] = useState<HelpCategory>("account");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const canSubmit = message.trim().length >= 10 && !submitting;

  const sendRequest = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setErrorMessage("");
    try {
      const { data } = await requestJson<{ data: { reference: string } }>(
        "/api/v1/support",
        { method: "POST", body: JSON.stringify({ message: message.trim(), category }) },
      );
      setReference(data.reference);
      setMessage("");
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Could not send your request. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="HELP & SUPPORT"
        title="How can we help?"
        subtitle="Find a quick answer or send a support request."
      />

      <PrimaryCard className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <PrimaryIcon name="heart-outline" className="bg-white" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Careminder support centre
            </Text>
            <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
              Help with accounts, reminders, reports and privacy settings.
            </Text>
          </View>
        </View>
      </PrimaryCard>

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Common questions
      </Text>
      {questions.map((item) => {
        const expanded = openQuestion === item.id;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() =>
              setOpenQuestion((current) => (current === item.id ? null : item.id))
            }
            className="active:opacity-75"
          >
            <PrimaryCard>
              <View className="flex-row items-center gap-3">
                <PrimaryIcon name={item.icon} />
                <Text className="flex-1 text-base font-semibold leading-5 text-brand-text">
                  {item.question}
                </Text>
                <AppIcon
                  name={expanded ? "chevron-up" : "chevron-down"}
                  size={22}
                  color={primaryColors.navy}
                />
              </View>
              {expanded ? (
                <View className="mt-4 border-t border-slate-200 pt-4">
                  <Text className="text-sm leading-6 text-[#4E5668]">{item.answer}</Text>
                </View>
              ) : null}
            </PrimaryCard>
          </Pressable>
        );
      })}

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Contact support
      </Text>
      {reference ? (
        <PrimaryCard className="bg-green-100">
          <View accessibilityRole="alert" className="items-center py-2">
            <AppIcon name="checkmark-circle" size={36} color={primaryColors.success} />
            <Text className="mt-2 text-center text-lg font-semibold text-brand-text">
              Request sent
            </Text>
            <Text className="mt-1 text-center text-sm leading-5 text-[#4E5668]">
              Reference {reference} · We will reply to your account email.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setReference(null)}
              className="mt-4 min-h-12 items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 active:opacity-75"
            >
              <Text className="font-semibold text-brand-navy">Send another request</Text>
            </Pressable>
          </View>
        </PrimaryCard>
      ) : (
        <PrimaryCard>
          <Text className="text-base font-semibold text-brand-text">
            What do you need help with?
          </Text>
          <View className="mt-3 flex-row flex-wrap gap-2">
            {(Object.keys(CATEGORY_LABELS) as HelpCategory[]).map((item) => {
              const isSelected = category === item;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}
                  onPress={() => setCategory(item)}
                  className={`min-h-12 items-center justify-center rounded-2xl border px-4 ${
                    isSelected
                      ? "border-brand-navy bg-brand-aqua"
                      : "border-black bg-white"
                  }`}
                >
                  <Text className="font-semibold text-brand-text">
                    {CATEGORY_LABELS[item]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text className="mb-2 mt-5 text-sm font-semibold text-brand-text">
            Tell us what happened
          </Text>
          <TextInput
            accessibilityLabel="Support request message"
            value={message}
            onChangeText={setMessage}
            placeholder="Include enough detail for us to understand the problem"
            placeholderTextColor="#7A8190"
            multiline
            maxLength={500}
            textAlignVertical="top"
            className="min-h-32 rounded-2xl border border-slate-200 bg-white px-4 py-4 text-base leading-6 text-brand-text"
          />
          <Text className="mt-2 text-right text-xs font-semibold text-[#687572]">
            {message.length}/500
          </Text>

          {errorMessage ? (
            <View className="mt-3 rounded-2xl bg-red-50 p-3">
              <Text className="text-sm font-bold text-brand-error">{errorMessage}</Text>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSubmit }}
            disabled={!canSubmit}
            onPress={sendRequest}
            className={`mt-4 min-h-14 flex-row items-center justify-center gap-2 rounded-2xl bg-brand-navy px-5 active:opacity-75 ${
              canSubmit ? "" : "opacity-40"
            }`}
          >
            <AppIcon name="send" size={20} color={primaryColors.white} />
            <Text className="text-base font-semibold text-white">
              {submitting ? "Sending…" : "Send support request"}
            </Text>
          </Pressable>
        </PrimaryCard>
      )}

      <PrimaryCard>
        <View className="flex-row items-center gap-3">
          <PrimaryIcon name="information-circle-outline" className="bg-white" />
          <View className="flex-1">
            <Text className="font-semibold text-brand-text">App information</Text>
            <Text className="mt-1 text-sm leading-5 text-[#687572]">
              Careminder · Version 1.0.0
            </Text>
          </View>
        </View>
      </PrimaryCard>

      <View className="mb-3 rounded-2xl border border-brand-warning bg-amber-50 p-4">
        <View className="flex-row items-start gap-3">
          <AppIcon name="warning-outline" size={22} color={primaryColors.warning} />
          <Text className="flex-1 text-sm leading-5 text-[#4E5668]">
            This app supports daily routines. It does not provide medical advice
            or emergency services.
          </Text>
        </View>
      </View>
    </PrimaryScreen>
  );
}
