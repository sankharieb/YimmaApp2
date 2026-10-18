// app/routines/_layout.tsx
import { Stack } from "expo-router";

export default function RoutinesLayout() {
  return (
    <Stack>
      <Stack.Screen name="player" options={{ title: "My Routine" }} />
    </Stack>
  );
}
