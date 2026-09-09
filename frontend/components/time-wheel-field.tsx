import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";

import { AppIcon } from "@/components/app-icon";

function parseTime(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return new Date(2000, 0, 1, 8, 0);
  return new Date(2000, 0, 1, Number(match[1]), Number(match[2]));
}

function formatTime(value: Date) {
  return `${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`;
}

export function TimeWheelField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  const selectedDate = parseTime(value);

  const handleChange = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type === "dismissed") {
      setVisible(false);
      return;
    }
    if (date) onChange(formatTime(date));
    if (Platform.OS === "android") setVisible(false);
  };

  return (
    <View>
      <Text className="mb-2 text-sm font-semibold text-brand-text">
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Choose ${label.toLowerCase()}`}
        onPress={() => setVisible(true)}
        className="min-h-14 flex-row items-center rounded-xl border border-slate-200 bg-white px-4 active:opacity-75"
      >
        <AppIcon name="time-outline" size={21} color="#123F4A" />
        <Text className="ml-3 flex-1 text-base text-brand-text">
          {value || formatTime(selectedDate)}
        </Text>
        <AppIcon name="chevron-forward" size={20} color="#123F4A" />
      </Pressable>
      {hint ? (
        <Text className="mt-1 text-xs text-[#687572]">{hint}</Text>
      ) : null}

      {visible && Platform.OS === "android" ? (
        <DateTimePicker
          value={selectedDate}
          mode="time"
          display="spinner"
          is24Hour
          onChange={handleChange}
          style={{ width: 320, height: 216, alignSelf: "center" }}
        />
      ) : null}

      {visible && Platform.OS === "ios" ? (
        <Modal
          transparent
          animationType="slide"
          visible
          onRequestClose={() => setVisible(false)}
        >
          <View className="flex-1 justify-end bg-black/40">
            <View className="rounded-t-3xl bg-white px-5 pb-8 pt-4">
              <View className="mb-2 flex-row items-center justify-between">
                <Text className="text-lg font-bold text-brand-text">
                  {/* {label} */}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setVisible(false)}
                  className="rounded-xl bg-brand-aqua px-4 py-2"
                >
                  <Text className="font-bold text-brand-navy">Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={selectedDate}
                mode="time"
                display="spinner"
                is24Hour
                themeVariant="light"
                onChange={handleChange}
                style={{ alignSelf: "center" }}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}
