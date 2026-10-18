// app/(tabs)/kdaily.tsx
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";

export default function KDailyRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/(tabs)/kids");
  }, [router]);

  return <View />;
}