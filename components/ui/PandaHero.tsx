// components/ui/PandaHero.tsx
import { useEffect, useRef } from "react";
import { Animated, Easing, Image, View } from "react-native";

// relative path from components/ui → project root → assets/panda
const pandaNeutral = require("../../assets/panda/panda-neutral.png");

export default function PandaHero() {
  const scale = useRef(new Animated.Value(1)).current;
  const floatY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // gentle breathing scale animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.04,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1.0,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // subtle floating animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatY, {
          toValue: -6,
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(floatY, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [scale, floatY]);

  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={{ transform: [{ translateY: floatY }, { scale }] }}>
        <Image
          source={pandaNeutral}
          style={{ width: 220, height: 220, resizeMode: "contain" }}
        />
      </Animated.View>
    </View>
  );
}
