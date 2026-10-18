import { Text, TouchableOpacity, View } from "react-native";

// ? Correct path — matches all other tabs
import { emitEvent } from "@domain/events";


export default function SpeechScreen() {
  const handleAttempt = async () => {
    await emitEvent({
      type: "SPEECH_ATTEMPT",
      ts: Date.now(),
      wordId: "hello",
      success: true,
    });
  };

  return (
    <View style={{ flex: 1, padding: 20, backgroundColor: "#fff" }}>
      <Text style={{ fontSize: 22, fontWeight: "800", color: "#111827" }}>
        Speech Practice
      </Text>

      <TouchableOpacity
        onPress={handleAttempt}
        style={{
          marginTop: 20,
          backgroundColor: "#2563eb",
          paddingVertical: 12,
          paddingHorizontal: 16,
          borderRadius: 12,
          alignSelf: "flex-start",
        }}
      >
        <Text style={{ color: "#fff", fontWeight: "800" }}>
          Record Speech Attempt
        </Text>
      </TouchableOpacity>
    </View>
  );
}
