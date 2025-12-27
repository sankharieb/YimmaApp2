import AsyncStorage from "@react-native-async-storage/async-storage";
import { Slot, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import ParentOnboardingModal from "../components/parent/ParentOnboardingModal";

const KEY = "yimma.onboarding.parent.v1";

export default function RootLayout() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [checked, setChecked] = useState(false);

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

  // ✅ In-app navigation (Step 1C)
  const onOpenPrivacy = () => router.push("/legal/privacy");
  const onOpenTerms = () => router.push("/legal/terms");

  // Prevent flashing the modal before storage check completes
  if (!checked) return null;

  return (
    <>
      <Slot />
      <ParentOnboardingModal
        visible={show}
        onDone={onDone}
        onOpenPrivacy={onOpenPrivacy}
        onOpenTerms={onOpenTerms}
      />
    </>
  );
}
