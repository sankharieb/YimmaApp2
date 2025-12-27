import { ScrollView, StyleSheet, Text } from "react-native";

export default function PrivacyScreen() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Privacy Policy</Text>
      <Text style={styles.body}>
        {`Yimma is designed for children and their families.

We collect as little data as possible.
• No accounts
• No ads
• No selling personal data

Camera access is optional and used only for Emotion Mirror.

Parents remain in control at all times.

Contact: support@yimma.ai`}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20 },
  title: { fontSize: 22, fontWeight: "700", marginBottom: 12 },
  body: { fontSize: 15, lineHeight: 22 },
});
