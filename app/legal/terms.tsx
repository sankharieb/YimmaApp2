import { ScrollView, StyleSheet, Text } from "react-native";

export default function TermsScreen() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Terms of Use</Text>
      <Text style={styles.body}>
        {`Yimma is a creative and emotional-support companion.

It does not provide medical advice or diagnoses.

Children should use Yimma with parental guidance.
Parents decide which features are appropriate.

By using Yimma, you agree to these terms.`}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20 },
  title: { fontSize: 22, fontWeight: "700", marginBottom: 12 },
  body: { fontSize: 15, lineHeight: 22 },
});
