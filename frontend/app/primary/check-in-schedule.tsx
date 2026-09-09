import { AppIcon } from "@/components/app-icon";
import { TimeWheelField } from "@/components/time-wheel-field";
import { ErrorState, LoadingState } from "@/components/data-states";
import { useApiResource } from "@/hooks/use-api-resource";
import { listConnections } from "@/services/api/care-connections";
import { updateCheckInSchedule } from "@/services/api/check-ins";
import { ApiClientError } from "@/services/api/client";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";

const reminderLeadOptions: { label: string; minutes: number }[] = [
  { label: "At check-in time", minutes: 0 },
  { label: "10 min before", minutes: 10 },
  { label: "30 min before", minutes: 30 },
];

const DAYS = [
  { key: "M", label: "Monday" },
  { key: "T", label: "Tuesday" },
  { key: "W", label: "Wednesday" },
  { key: "T2", label: "Thursday" },
  { key: "F", label: "Friday" },
  { key: "S", label: "Saturday" },
  { key: "S2", label: "Sunday" },
];

function minuteToTimeString(minute: number) {
  const h = String(Math.floor(minute / 60)).padStart(2, "0");
  const m = String(minute % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function timeStringToMinute(value: string) {
  const [h, m] = value.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export default function CheckInScheduleScreen() {
  const { id: secondaryUserId } = useLocalSearchParams<{ id?: string }>();

  const loader = useCallback(async () => {
    const { data } = await listConnections();
    const connection = secondaryUserId
      ? data.connections.find((c) => c.secondaryUser?.id === secondaryUserId)
      : data.connections[0];
    return connection ?? null;
  }, [secondaryUserId]);

  const { data: connection, isLoading, error, reload } = useApiResource(loader);

  const [time, setTime] = useState("08:00");
  const [leadMinutes, setLeadMinutes] = useState(10);
  const [missedAlert, setMissedAlert] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    if (connection?.checkInSchedule) {
      const s = connection.checkInSchedule;
      if (Number.isFinite(s.timeMinute)) setTime(minuteToTimeString(s.timeMinute));
      if (Number.isFinite(s.reminderLeadMinutes)) setLeadMinutes(s.reminderLeadMinutes);
      if (typeof s.missedAlertEnabled === "boolean") setMissedAlert(s.missedAlertEnabled);
    }
  }, [connection]);

  const firstName = connection?.secondaryUser?.fullName?.split(" ")[0] ?? "them";

  const save = async () => {
    if (!connection) return;
    const targetId = connection.secondaryUser?.id;
    if (!targetId) return;

    setSaving(true);
    setMessage("");
    try {
      await updateCheckInSchedule(targetId, {
        timeMinute: timeStringToMinute(time),
        reminderLeadMinutes: leadMinutes,
        missedAlertEnabled: missedAlert,
      });
      setMessage(`Schedule saved: ${time} daily.`);
      setIsError(false);
    } catch (err) {
      setMessage(
        err instanceof ApiClientError ? err.message : "Could not save schedule.",
      );
      setIsError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="DAILY CHECK-IN"
        title="Check-in schedule"
        subtitle={`Choose when ${firstName} is reminded to complete their daily check-in.`}
      />

      {isLoading ? (
        <LoadingState message="Loading schedule…" />
      ) : error && !connection ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <>
          <PrimaryCard className="bg-brand-aqua">
            <View className="flex-row items-center gap-3">
              <PrimaryIcon name="happy-outline" className="bg-white" />
              <View className="flex-1">
                <Text className="text-base font-semibold text-brand-text">Current schedule</Text>
                <Text className="mt-1 text-xl font-semibold text-brand-navy">
                  Every day at {time}
                </Text>
              </View>
            </View>
          </PrimaryCard>

          <View className="mb-4">
            <TimeWheelField
              label="Check-in time"
              value={time}
              onChange={(value) => {
                setTime(value);
                setMessage("");
              }}
            />
          </View>

          <Text className="mb-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
            Reminder
          </Text>
          {reminderLeadOptions.map((option) => {
            const selected = option.minutes === leadMinutes;
            return (
              <Pressable
                key={option.label}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  setLeadMinutes(option.minutes);
                  setMessage("");
                }}
                className={`mb-2 min-h-14 flex-row items-center rounded-2xl border border-slate-200 px-4 ${selected ? "bg-brand-aqua" : "bg-white"}`}
              >
                <AppIcon
                  name={selected ? "radio-button-on" : "radio-button-off"}
                  size={23}
                  color={primaryColors.navy}
                />
                <Text className="ml-3 flex-1 font-semibold text-brand-text">{option.label}</Text>
              </Pressable>
            );
          })}

          <PrimaryCard className="mt-2">
            <View className="flex-row items-center gap-3">
              <PrimaryIcon name="alert-circle-outline" />
              <View className="flex-1">
                <Text className="text-base font-semibold text-brand-text">
                  Missed check-in alert
                </Text>
                <Text className="mt-1 text-sm leading-5 text-[#687572]">
                  Alert you when {firstName} misses a check-in.
                </Text>
              </View>
              <Switch
                value={missedAlert}
                onValueChange={(value) => {
                  setMissedAlert(value);
                  setMessage("");
                }}
                trackColor={{ false: "#A7ACB8", true: primaryColors.aqua }}
                thumbColor={missedAlert ? primaryColors.navy : primaryColors.white}
              />
            </View>
          </PrimaryCard>

          {message ? (
            <PrimaryCard className={isError ? "bg-red-50" : "bg-green-50"}>
              <Text className={`text-sm font-bold ${isError ? "text-brand-error" : "text-brand-success"}`}>
                {message}
              </Text>
            </PrimaryCard>
          ) : null}

          <PrimaryButton
            label="Save check-in schedule"
            icon="calendar-outline"
            onPress={save}
            busy={saving}
            disabled={saving}
          />
        </>
      )}
    </PrimaryScreen>
  );
}
