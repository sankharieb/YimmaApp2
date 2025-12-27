// app/(tabs)/safechat.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

type Role = "child" | "caregiver";
type Msg = { id: string; role: Role; text: string; ts: number };

const KEY = "yimma.safechat.v1";
const BAD_WORDS = ["stupid","idiot","hate","dumb","ugly","fuck","fucking","shit","bitch","asshole"];

export default function SafeChat() {
  const [role, setRole] = useState<Role>("child");
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const listRef = useRef<FlatList<Msg>>(null);

  useEffect(() => { (async () => { const raw = await AsyncStorage.getItem(KEY); if (raw) setMsgs(JSON.parse(raw)); })(); }, []);
  useEffect(() => { AsyncStorage.setItem(KEY, JSON.stringify(msgs)); }, [msgs]);

  const sanitize = (t: string) => {
    let out = t;
    for (const w of BAD_WORDS) {
      const re = new RegExp(`\\b${escapeRegExp(w)}\\b`, "ig");
      out = out.replace(re, "•••");
    }
    if (out.length > 500) out = out.slice(0, 500) + "…";
    return out;
  };

  const send = () => {
    const txt = sanitize(input.trim());
    if (!txt) return;
    const m: Msg = { id: String(Date.now()), role, text: txt, ts: Date.now() };
    setMsgs((prev) => [...prev, m]);
    setInput("");
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.header}>
        <Text style={styles.title}>Safe Chat</Text>
        <View style={styles.roles}>
          <RoleBtn label="Child" active={role === "child"} onPress={() => setRole("child")} />
          <RoleBtn label="Caregiver" active={role === "caregiver"} onPress={() => setRole("caregiver")} />
        </View>
      </View>

      <FlatList
        ref={listRef}
        data={msgs}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => <Bubble msg={item} me={item.role === role} />}
        contentContainerStyle={{ padding: 12 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
      />

      <View style={styles.inputRow}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={role === "child" ? "Type as the child…" : "Type as the caregiver…"}
          style={styles.input}
          multiline
          maxLength={600}
          accessibilityLabel="Message input"
        />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Send message" style={styles.send} onPress={send}>
          <Text style={styles.sendTxt}>Send</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <Text style={styles.hint}>• Messages are stored locally. • Bad words are masked. • History can’t be deleted here.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

function Bubble({ msg, me }: { msg: Msg; me: boolean }) {
  const who = msg.role === "child" ? "Child" : "Caregiver";
  return (
    <View style={[styles.bubbleWrap, me ? styles.right : styles.left]}>
      <View style={[styles.bubble, me ? styles.bubbleMe : styles.bubbleOther]}>
        <Text style={styles.meta}>{who} • {new Date(msg.ts).toLocaleTimeString()}</Text>
        <Text style={styles.text}>{msg.text}</Text>
      </View>
    </View>
  );
}

function RoleBtn({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Switch to ${label} role`} onPress={onPress} style={[styles.role, active && styles.roleActive]}>
      <Text style={[styles.roleTxt, active && styles.roleTxtActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function escapeRegExp(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, backgroundColor: "#fff" },
  title: { fontSize: 22, fontWeight: "800" },
  roles: { flexDirection: "row", gap: 8, marginTop: 10 },
  role: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: "#d1d5db" },
  roleActive: { backgroundColor: "#111827", borderColor: "#111827" },
  roleTxt: { color: "#111827", fontWeight: "700" },
  roleTxtActive: { color: "#fff" },
  bubbleWrap: { flexDirection: "row", marginVertical: 6 },
  left: { justifyContent: "flex-start" },
  right: { justifyContent: "flex-end" },
  bubble: { maxWidth: "80%", padding: 12, borderRadius: 14 },
  bubbleMe: { backgroundColor: "#dbeafe" },
  bubbleOther: { backgroundColor: "#f3f4f6" },
  meta: { fontSize: 11, color: "#6b7280", marginBottom: 4 },
  text: { fontSize: 16, color: "#111827" },
  inputRow: { flexDirection: "row", gap: 8, padding: 12, backgroundColor: "#fff" },
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#f3f4f6", borderRadius: 10 },
  send: { alignSelf: "flex-end", backgroundColor: "#2563eb", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  sendTxt: { color: "#fff", fontWeight: "800" },
  footer: { paddingHorizontal: 16, paddingBottom: 12, backgroundColor: "#fff" },
  hint: { color: "#6b7280", fontSize: 12 },
});










