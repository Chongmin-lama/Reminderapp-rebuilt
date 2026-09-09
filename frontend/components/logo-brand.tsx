/**
 * LogoBrand — renders the Careminder logo + wordmark.
 *
 * Uses the rasterized logo.jpg via expo-image, which handles JPG reliably
 * on both Android and iOS.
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
        source={require("../assets/images/logo.jpg")}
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
