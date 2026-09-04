import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { router } from "expo-router";

import { Card, IconBox, Screen } from "@/components/app-ui";
import {
  LargeActionButton,
  SecondaryPageHeader,
} from "@/components/secondary-ui";
import { listConnections } from "@/services/api/care-connections";

const QUESTIONS = [
  {
    icon: "checkbox" as const,
    title: "How do I complete a task?",
    answer:
      "Open a task and tap Mark as completed. Add a note or photo when the task asks for proof.",
  },
  {
    icon: "time" as const,
    title: "How do I snooze a reminder?",
    answer:
      "Open the reminder and choose 5, 10, 15 or 30 minutes. The original due time does not change.",
  },
  {
    icon: "happy" as const,
    title: "Who can see my check-in?",
    answer:
      "You choose whether your reflection is private or shared. Private reflections stay hidden from your Care Taker.",
  },
  {
    icon: "key" as const,
    title: "I forgot my password",
    answer:
      "Ask your Care Taker to reset your Care Receiver password, then choose a new password when you sign in.",
  },
];

export default function SecondaryHelpScreen() {
  const [caregiverName, setCaregiverName] = useState("your Care Taker");
  const [openQuestion, setOpenQuestion] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listConnections()
      .then(({ data }) => {
        const caregiver = data.connections.find(
          (item) => item.status === "active",
        )?.counterpart?.fullName;
        if (active && caregiver) setCaregiverName(caregiver);
      })
      .catch(() => {
        // Keep the neutral label when the connection cannot be loaded offline.
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <Screen>
      <SecondaryPageHeader
        showBack
        eyebrow="HELP & SUPPORT"
        title="How can we help?"
        subtitle="Simple guides for using your reminders and check-ins."
      />

      <Card className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <IconBox name="person" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Your Care Taker is {caregiverName}
            </Text>
            <Text className="mt-1 text-sm text-[#4E5668]">
              Contact her if a task or reminder looks incorrect.
            </Text>
          </View>
        </View>
      </Card>

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Common questions
      </Text>
      {QUESTIONS.map((question) => {
        const expanded = openQuestion === question.title;
        return (
          <Pressable
            key={question.title}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setOpenQuestion(expanded ? null : question.title)}
            className="mb-3 active:opacity-75"
          >
            <Card>
              <View className="flex-row items-center gap-3">
                <IconBox name={question.icon} />
                <Text className="flex-1 text-base font-semibold text-brand-text">
                  {question.title}
                </Text>
                <Text className="text-xl font-bold text-brand-navy">
                  {expanded ? "−" : "+"}
                </Text>
              </View>
              {expanded ? (
                <Text className="mt-4 border-t border-slate-200 pt-4 text-sm leading-6 text-[#4E5668]">
                  {question.answer}
                </Text>
              ) : null}
            </Card>
          </Pressable>
        );
      })}

      <View className="mt-2 gap-3">
        <LargeActionButton
          label="Contact support"
          icon="chatbubble-ellipses"
          onPress={() =>
            Alert.alert(
              "Contact your Care Taker",
              `${caregiverName} can help with account access, tasks, reminders and check-ins.`,
            )
          }
        />
        <LargeActionButton
          label="Privacy and terms"
          icon="shield-checkmark"
          variant="secondary"
          onPress={() => router.push("/secondary/sharing" as never)}
        />
      </View>

      <Text className="mb-4 mt-5 text-center text-xs leading-5 text-[#687572]">
        This app supports daily routines. It does not provide medical advice or
        emergency services.
      </Text>
    </Screen>
  );
}
