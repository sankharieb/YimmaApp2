// components/ui/parallax-scroll-view.tsx
import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";

export default function ParallaxScrollView({
  headerHeight = 180,
  header,
  children,
  contentContainerStyle,
}: {
  headerHeight?: number;
  header?: React.ReactNode;
  children: React.ReactNode;
  contentContainerStyle?: any;
}) {
  return (
    <ScrollView
      contentContainerStyle={[styles.content, contentContainerStyle]}
      showsVerticalScrollIndicator={false}
    >
      {header ? <View style={[styles.header, { height: headerHeight }]}>{header}</View> : null}
      <View style={styles.body}>{children}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 28,
    backgroundColor: "#fff",
  },
  header: {
    width: "100%",
    justifyContent: "flex-end",
    padding: 16,
    backgroundColor: "#F3F4F6",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  body: {
    padding: 16,
  },
});
