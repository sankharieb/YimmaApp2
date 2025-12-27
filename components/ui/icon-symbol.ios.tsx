// app/components/ui/icon-symbol.tsx
import React from "react";
import { Text, TextStyle } from "react-native";

/** Simple placeholder icon component that renders an emoji or symbol text. */
export function IconSymbol({ name, size = 18, color = "#111827", style }: { name: string; size?: number; color?: string; style?: TextStyle }) {
  return <Text style={[{ fontSize: size, color, includeFontPadding: false }, style]}>{name}</Text>;
}






