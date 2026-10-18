// components/ui/collapsible.tsx
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";

type Props = {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  style?: ViewStyle;
};

export function Collapsible({ title, children, defaultOpen = false, style }: Props) {
  const [open, setOpen] = useState(defaultOpen);

  const icon = useMemo(() => (open ? "▾" : "▸"), [open]);

  return (
    <View style={[styles.card, style]}>
      <Pressable onPress={() => setOpen((v) => !v)} style={styles.header}>
        <Text style={styles.icon}>{icon}</Text>
        <Text style={styles.title}>{title}</Text>
      </Pressable>

      {open && <View style={styles.body}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: "#F9FAFB",
  },
  icon: { fontSize: 16, fontWeight: "900", color: "#111827", width: 18, textAlign: "center" },
  title: { fontSize: 14, fontWeight: "900", color: "#111827" },
  body: { padding: 12 },
});
