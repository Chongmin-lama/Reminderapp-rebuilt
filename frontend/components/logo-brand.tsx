/**
 * LogoBrand — renders the Careminder logo + wordmark.
 *
 * The SVG is loaded via expo-image which handles SVG natively on both
 * Android and iOS without a transformer.
 *
 * Usage:
 *   <LogoBrand size={72} />           — logo only
 *   <LogoBrand size={72} showName />  — logo + "Careminder" wordmark below
 */
import { Image } from "expo-image";
import { Text, View } from "react-native";

type Props = {
  /** Width and height of the logo square. Default 64. */
  size?: number;
  /** Show the "Careminder" text below the logo. Default false. */
  showName?: boolean;
  /** Text colour for the wordmark. Default brand navy. */
  nameColor?: string;
};

export function LogoBrand({ size = 64, showName = false, nameColor = "#293681" }: Props) {
  return (
    <View className="items-center">
      <Image
        source={require("@/assets/images/logo.svg")}
        style={{ width: size, height: size, borderRadius: size * 0.2 }}
        contentFit="contain"
        accessibilityLabel="Careminder logo"
      />
      {showName ? (
        <Text
          style={{
            marginTop: 8,
            fontSize: size * 0.28,
            fontWeight: "700",
            color: nameColor,
            letterSpacing: -0.5,
          }}
        >
          Careminder
        </Text>
      ) : null}
    </View>
  );
}
