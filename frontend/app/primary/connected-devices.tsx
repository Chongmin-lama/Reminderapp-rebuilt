import { AppIcon } from "@/components/app-icon";
import { useState } from "react";
import { Text, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";

export default function ConnectedDevicesScreen() {
  const [deviceConnected, setDeviceConnected] = useState(true);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = () => {
    setMessage(deviceConnected ? "Device list refreshed. One trusted device found." : "Device list refreshed. No trusted devices found.");
  };

  const removeDevice = () => {
    setDeviceConnected(false);
    setConfirmingRemoval(false);
    setMessage("Ram's Samsung Galaxy was signed out and removed.");
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="SECURITY"
        title="Connected devices"
        subtitle="Review devices that can open Ram's Care Receiver account."
        actionIcon="refresh-outline"
        onAction={refresh}
      />

      <PrimaryCard className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <PrimaryIcon name="shield-checkmark-outline" className="bg-white" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">{deviceConnected ? "1 trusted device" : "No trusted devices"}</Text>
            <Text className="mt-1 text-sm leading-5 text-[#4E5668]">Removing a device signs Ram out on that device.</Text>
          </View>
        </View>
      </PrimaryCard>

      {deviceConnected ? (
        <PrimaryCard>
          <View className="flex-row items-start gap-3">
            <PrimaryIcon name="phone-portrait-outline" />
            <View className="flex-1">
              <View className="flex-row items-center gap-2">
                <Text className="flex-1 text-lg font-semibold text-brand-text">Samsung Galaxy A14</Text>
                <View className="rounded-full bg-brand-success px-3 py-1">
                  <Text className="text-xs font-semibold text-white">TRUSTED</Text>
                </View>
              </View>
              <Text className="mt-2 text-sm text-[#687572]">Android - Kathmandu, Nepal</Text>
              <Text className="mt-1 text-sm text-[#687572]">Last active today at 8:34 AM</Text>
            </View>
          </View>

          <View className="my-4 h-px bg-slate-200" />
          <PrimaryButton
            label="Remove this device"
            icon="log-out-outline"
            variant="danger"
            onPress={() => {
              setConfirmingRemoval(true);
              setMessage("");
            }}
          />
        </PrimaryCard>
      ) : (
        <PrimaryCard className="items-center py-8">
          <View className="h-20 w-20 items-center justify-center rounded-full bg-blue-50">
            <AppIcon name="phone-portrait-outline" size={40} color={primaryColors.navy} />
          </View>
          <Text className="mt-4 text-center text-xl font-semibold text-brand-text">No connected devices</Text>
          <Text className="mt-2 text-center text-sm leading-5 text-[#687572]">A device will appear here after Ram signs in again.</Text>
        </PrimaryCard>
      )}

      {confirmingRemoval ? (
        <PrimaryCard className="bg-red-50">
          <View className="flex-row items-start gap-3">
            <AppIcon name="warning-outline" size={27} color={primaryColors.error} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-brand-text">Remove this trusted device?</Text>
              <Text className="mt-1 text-sm leading-5 text-[#687572]">Ram will need the account password to sign in again.</Text>
            </View>
          </View>
          <View className="mt-4 gap-3">
            <PrimaryButton label="Yes, remove device" icon="trash-outline" variant="danger" onPress={removeDevice} />
            <PrimaryButton label="Keep device" variant="secondary" onPress={() => setConfirmingRemoval(false)} />
          </View>
        </PrimaryCard>
      ) : null}

      {message ? (
        <PrimaryCard className="bg-green-50">
          <Text className="text-sm font-bold text-brand-success">{message}</Text>
        </PrimaryCard>
      ) : null}
    </PrimaryScreen>
  );
}
