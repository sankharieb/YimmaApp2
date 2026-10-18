// app/_layout.tsx
// ✅ FULL FILE — Root layout
// - Shows ParentOnboardingModal once
// - Initializes audio once for the whole app (fixes “mute” issues across screens)

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Slot, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { initAudioOnce } from "../ai/audioBus";
import ParentOnboardingModal from "../components/parent/ParentOnboardingModal";

const KEY = "yimma.onboarding.parent.v1";

export default function RootLayout() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    initAudioOnce();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const v = await AsyncStorage.getItem(KEY);
        if (v !== "done") setShow(true);
      } finally {
        setChecked(true);
      }
    })();
  }, []);

  const onDone = async () => {
    await AsyncStorage.setItem(KEY, "done");
    setShow(false);
  };

  const onOpenPrivacy = () => router.push("/legal/privacy");
  const onOpenTerms = () => router.push("/legal/terms");

  if (!checked) return null;

  return (
    <View style={styles.appShell}>
      <Slot />
      {show ? (
        <ParentOnboardingModal
          visible={show}
          onDone={onDone}
          onOpenPrivacy={onOpenPrivacy}
          onOpenTerms={onOpenTerms}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  appShell: {
    flex: 1,
    backgroundColor: "#F7F7FB",
    overflow: "hidden",
  },
});
