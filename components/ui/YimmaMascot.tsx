// components/ui/YimmaMascot.tsx
// Yimma Mascot Renderer
// Uses the centralized mascot pose registry

import { Image, StyleSheet, View } from "react-native";
import { MascotPose, mascotPoses } from "./mascotPoses";

type Props = {
  pose?: MascotPose;
  size?: number;
};

export default function YimmaMascot({ pose = "idle", size = 160 }: Props) {
  const source = mascotPoses[pose] ?? mascotPoses.idle;

  return (
    <View style={styles.container}>
      <Image
        source={source}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
  },
});