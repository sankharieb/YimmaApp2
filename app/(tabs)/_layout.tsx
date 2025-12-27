import { Tabs } from "expo-router";

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarLabelStyle: { fontWeight: "700" },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />

      <Tabs.Screen name="daily" options={{ title: "Daily" }} />
      <Tabs.Screen name="calm" options={{ title: "Calm" }} />
      <Tabs.Screen name="lifeskills" options={{ title: "Life Skills" }} />
      <Tabs.Screen name="games" options={{ title: "Games" }} />
      <Tabs.Screen name="drawing" options={{ title: "Draw" }} />

      <Tabs.Screen name="emotion-mirror" options={{ title: "Mirror" }} />

      <Tabs.Screen name="insights" options={{ title: "Insights" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />

      {/* If settings is root /settings.tsx, remove this tab screen */}
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />

      {/* Hidden routes that are actually inside (tabs) */}
      <Tabs.Screen name="stories" options={{ href: null }} />
      <Tabs.Screen name="library" options={{ href: null }} />
      <Tabs.Screen name="firstthen" options={{ href: null }} />
      <Tabs.Screen name="safechat" options={{ href: null }} />
      <Tabs.Screen name="sensory" options={{ href: null }} />
      <Tabs.Screen name="rewards" options={{ href: null }} />
      <Tabs.Screen name="speech" options={{ href: null }} />
      <Tabs.Screen name="careplan" options={{ href: null }} />
      <Tabs.Screen name="clinician" options={{ href: null }} />
      <Tabs.Screen name="about" options={{ href: null }} />

      <Tabs.Screen name="story-seed" options={{ title: "Stories" }} />

      <Tabs.Screen name="emotion" options={{ href: null }} />
      <Tabs.Screen name="explore" options={{ href: null }} />
    </Tabs>
  );
}
