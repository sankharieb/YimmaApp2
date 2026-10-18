// components/Confetti.tsx
import React, { useEffect, useRef } from "react";
import { Animated, Dimensions, StyleSheet, Text, View } from "react-native";

const COLORS = ["#F59E0B", "#10B981", "#3B82F6", "#EF4444", "#8B5CF6", "#F472B6"];
const EMOJIS = ["?", "??", "?", "??", "??"];

type Piece = {
  x: Animated.Value;
  y: Animated.Value;
  rotate: Animated.Value;
  scale: Animated.Value;
  color: string;
  emoji: string;
  delay: number;
};

const { width, height } = Dimensions.get("window");

export default function Confetti({ visible, duration = 1200 }: { visible: boolean; duration?: number }) {
  const pieces = useRef<Piece[]>(
    [...Array(28)].map((_, i) => ({
      x: new Animated.Value(Math.random() * width),
      y: new Animated.Value(-40),
      rotate: new Animated.Value(0),
      scale: new Animated.Value(0.8 + Math.random() * 0.6),
      color: COLORS[i % COLORS.length],
      emoji: EMOJIS[i % EMOJIS.length],
      delay: Math.floor(Math.random() * 180),
    }))
  ).current;

  useEffect(() => {
    if (!visible) return;
    const anims = pieces.map((p) =>
      Animated.parallel([
        Animated.timing(p.y, { toValue: height * (0.7 + Math.random() * 0.3), duration, delay: p.delay, useNativeDriver: true }),
        Animated.timing(p.rotate, { toValue: 1, duration, delay: p.delay, useNativeDriver: true }),
      ])
    );
    Animated.stagger(10, anims).start();
  }, [visible, duration, pieces]);

  if (!visible) return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => {
        const rotate = p.rotate.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${Math.random() * 720 - 360}deg`] });
        return (
          <Animated.View
            key={i}
            style={{
              position: "absolute",
              transform: [{ translateX: p.x }, { translateY: p.y }, { rotate }, { scale: p.scale }],
            }}
          >
            <View style={[styles.dot, { backgroundColor: p.color }]} />
            <Text style={styles.emoji}>{p.emoji}</Text>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { width: 6, height: 10, borderRadius: 2, opacity: 0.9, position: "absolute", left: -4, top: -6 },
  emoji: { fontSize: 18 },
});
