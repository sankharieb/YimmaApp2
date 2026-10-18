// app/(tabs)/_layout.tsx
// ✅ FULL FILE — MINIMAL STABLE TABS LAYOUT
// ✅ Removed invalid gestureEnabled prop
// ✅ Keeps tabs clean and stable
// ✅ No architecture change

import { Tabs } from "expo-router";

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarLabelStyle: { fontWeight: "700" },
        tabBarStyle: {
          backgroundColor: "#FFFFFF",
          borderTopColor: "#E5E7EB",
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="kids" options={{ title: "Kids" }} />
      <Tabs.Screen name="play" options={{ title: "Play" }} />
      <Tabs.Screen name="games" options={{ title: "Games" }} />
      <Tabs.Screen name="about" options={{ href: null }} />
      <Tabs.Screen name="calm-folder" options={{ href: null }} />
      <Tabs.Screen name="calm" options={{ href: null }} />
      <Tabs.Screen name="caregiver-folder" options={{ href: null }} />
      <Tabs.Screen name="caregiver" options={{ href: null }} />
      <Tabs.Screen name="careplan" options={{ href: null }} />
      <Tabs.Screen name="clinician" options={{ href: null }} />
      <Tabs.Screen name="create-folder" options={{ href: null }} />
      <Tabs.Screen name="drawing" options={{ href: null }} />
      <Tabs.Screen name="emotion-mirror" options={{ href: null }} />
      <Tabs.Screen name="emotion" options={{ href: null }} />
      <Tabs.Screen name="explore" options={{ href: null }} />
      <Tabs.Screen name="firstthen" options={{ href: null }} />
      <Tabs.Screen name="insights" options={{ href: null }} />
      <Tabs.Screen name="kdaily" options={{ href: null }} />
      <Tabs.Screen name="lifeskills" options={{ href: null }} />
      <Tabs.Screen name="play-folder" options={{ href: null }} />
      <Tabs.Screen name="profile" options={{ href: null }} />
      <Tabs.Screen name="rewards" options={{ href: null }} />
      <Tabs.Screen name="safechat" options={{ href: null }} />
      <Tabs.Screen name="sensory" options={{ href: null }} />
      <Tabs.Screen name="settings" options={{ href: null }} />
      <Tabs.Screen name="speech" options={{ href: null }} />
      <Tabs.Screen name="stories" options={{ href: null }} />
      <Tabs.Screen name="story-seed" options={{ href: null }} />
    </Tabs>
  );
}
