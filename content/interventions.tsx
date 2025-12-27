import * as Speech from "expo-speech";
import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import type { Intervention } from "@ai/policy";

export function InterventionModal({
  shown, onClose, intervention,
}: { shown: boolean; onClose: () => void; intervention: Intervention | null }) {
  if (!shown || !intervention) return null;

  const say = (t: string) => Speech.speak(t, { rate: 0.98 });

  let title = "Let’s try this";
  let body = "";
  switch (intervention.kind) {
    case "CALM_CARD":
      title = "Take a Calm Break";
      body =
        intervention.preset === "breathing" ? "Breathe in… 1…2…3… out… 1…2…3…" :
        intervention.preset === "squeeze"   ? "Squeeze your hands tight… and relax." :
                                              "Let’s count 5 things you see.";
      break;
    case "ASK_BREAK":
      title = "Need a Break?";
      body = "You can ask for a 2-minute break, then we’ll try again.";
      break;
    case "VISUAL_TIMER_HINT":
      title = "Try the Timer";
      body = "Let’s turn on the visual timer to finish this step together.";
      break;
    case "SOCIAL_STORY":
      title = "Try Again Story";
      body = "Sometimes we need a second try. First we pause, then we try one small step.";
      break;
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.bg}>
        <View style={s.card}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.body}>{body}</Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
            <TouchableOpacity style={[s.btn, s.ghost]} onPress={() => say(body)}>
              <Text style={s.btnTxt}>??? Speak</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.btn, s.primary]} onPress={onClose}>
              <Text style={[s.btnTxt, { color: "#fff" }]}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  bg:{flex:1,backgroundColor:"rgba(0,0,0,0.35)",justifyContent:"center",alignItems:"center"},
  card:{width:"86%",backgroundColor:"#fff",borderRadius:12,padding:16,borderWidth:1,borderColor:"#e5e7eb"},
  title:{fontWeight:"900",fontSize:18,color:"#111827"},
  body:{marginTop:6,color:"#111827"},
  btn:{paddingVertical:10,paddingHorizontal:14,borderRadius:10},
  primary:{backgroundColor:"#2563eb",borderColor:"#2563eb"},
  ghost:{borderWidth:1,borderColor:"#e5e7eb",backgroundColor:"#fff"},
  btnTxt:{fontWeight:"900",color:"#111827"},
});






