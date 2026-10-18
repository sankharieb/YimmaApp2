import { Stack } from "expo-router";

export default function LibraryLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTitleStyle: { fontWeight: "900" },
      }}
    >
      <Stack.Screen
        name="index"
        options={{ title: "Library" }}
      />

      <Stack.Screen
        name="[id]"
        options={{ title: "Drawing", headerBackTitle: "Library" }}
      />

      <Stack.Screen
        name="piece/[id]"
        options={{ title: "Piece", headerBackTitle: "Library" }}
      />

      <Stack.Screen
        name="cartoon/[id]"
        options={{ title: "Cartoon", headerBackTitle: "Library" }}
      />
    </Stack>
  );
}