// app/mission/preview.tsx
// ✅ FULL FILE — Mission Preview (v3.1)
// ✅ Mission Preview is now the AI / generated mission path
// ✅ Guard: if a routine-linked mission reaches this screen, forward to /routines/player
// ✅ Keeps MissionPlayer remount safety via `key`
// ✅ Keeps buildMissionScriptServerFirst for Help / Calm / custom generated flows
// ✅ FIX: non-routine mission completion now writes back to Kids Daily storage
// ✅ FIX: caregiver progress can now reflect completed non-routine missions too

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, View } from "react-native";

import {
  buildMissionScriptServerFirst,
  type KidProfile,
  type MissionMode,
  type MissionScript,
} from "../../ai/storygen";
import MissionPlayer from "../../components/ui/MissionPlayer";

const DAILY_MISSIONS_KEY = "yimma.dailyMissions.v1";

type StoredMissionStatus = "todo" | "active" | "done";

type StoredDailyMission = {
  id: string;
  text: string;
  mode: string;
  status: StoredMissionStatus;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  routineId?: string;
  routineName?: string;
  stepId?: string;
  stepIndex?: number;
  minutes?: number;
  tip?: string;
  narration?: string;
  mediaKind?: "image" | "video" | null;
};

function cleanText(v: any, max = 120) {
  return String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function normalizeMode(mode: any): MissionMode {
  const m = String(mode ?? "routine").toLowerCase().trim();

  if (
    m === "routine" ||
    m === "selfcare" ||
    m === "calm" ||
    m === "help" ||
    m === "move" ||
    m === "objects"
  ) {
    return m;
  }

  if (m === "active") return "move";
  if (m === "creative") return "objects";

  return "routine";
}

function safeKid(params: any): KidProfile {
  const name = cleanText(params?.kidName ?? params?.name ?? "Kid", 24) || "Kid";
  const ageRaw = Number(params?.kidAge ?? params?.age ?? 6);
  const age = Number.isFinite(ageRaw) ? Math.max(2, Math.min(14, ageRaw)) : 6;
  return { name, age };
}

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizeMissionStatus(value: unknown): StoredMissionStatus {
  const v = String(value ?? "").trim().toLowerCase();
  if (v === "done") return "done";
  if (v === "active") return "active";
  return "todo";
}

function sanitizeStoredMission(raw: any): StoredDailyMission | null {
  if (!raw || typeof raw !== "object") return null;

  const text = String(raw.text ?? raw.title ?? "").trim();
  if (!text) return null;

  const createdAt = Number(raw.createdAt);
  const startedAt = Number(raw.startedAt);
  const completedAt = Number(raw.completedAt);
  const stepIndex = Number(raw.stepIndex ?? raw.startStepIndex);
  const minutes = Number(raw.minutes);
  const mediaKindRaw = raw.mediaKind;

  return {
    id: String(raw.id ?? ""),
    text,
    mode: String(raw.mode ?? "routine"),
    status: normalizeMissionStatus(raw.status),
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    startedAt: Number.isFinite(startedAt) ? startedAt : undefined,
    completedAt: Number.isFinite(completedAt) ? completedAt : undefined,
    routineId: raw.routineId ? String(raw.routineId) : undefined,
    routineName: raw.routineName ? String(raw.routineName) : raw.source ? String(raw.source) : undefined,
    stepId: raw.stepId ? String(raw.stepId) : undefined,
    stepIndex: Number.isFinite(stepIndex) ? stepIndex : undefined,
    minutes: Number.isFinite(minutes) ? minutes : undefined,
    tip: raw.tip ? String(raw.tip) : undefined,
    narration: raw.narration ? String(raw.narration) : undefined,
    mediaKind: mediaKindRaw === "image" || mediaKindRaw === "video" ? mediaKindRaw : null,
  };
}

function sanitizeStoredMissionList(rawList: any): StoredDailyMission[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map(sanitizeStoredMission).filter(Boolean) as StoredDailyMission[];
}

function parseStoredDaily(raw: string | null): StoredDailyMission[] {
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      return sanitizeStoredMissionList(parsed);
    }

    if (parsed && typeof parsed === "object") {
      const byDay = (parsed as any).byDay;
      if (byDay && typeof byDay === "object") {
        return sanitizeStoredMissionList(byDay[todayKey()] ?? []);
      }

      if (Array.isArray((parsed as any).missions)) {
        return sanitizeStoredMissionList((parsed as any).missions);
      }

      if (Array.isArray((parsed as any).items)) {
        return sanitizeStoredMissionList((parsed as any).items);
      }
    }

    return [];
  } catch {
    return [];
  }
}

function saveShapeFromExisting(raw: string | null, next: StoredDailyMission[]) {
  const key = todayKey();

  try {
    if (!raw) {
      return JSON.stringify({ version: 2, byDay: { [key]: next } });
    }

    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      return JSON.stringify(next);
    }

    if (parsed && typeof parsed === "object") {
      const byDay = parsed.byDay && typeof parsed.byDay === "object" ? parsed.byDay : {};
      return JSON.stringify({
        version: Number(parsed.version) || 2,
        byDay: {
          ...byDay,
          [key]: next,
        },
      });
    }
  } catch {}

  return JSON.stringify({ version: 2, byDay: { [key]: next } });
}

function normalizeMissionIds(rawMissionId: string) {
  const base = String(rawMissionId ?? "").trim();
  if (!base) return [];

  const ids = new Set<string>();
  ids.add(base);

  if (base.startsWith("single_")) {
    ids.add(base.slice("single_".length));
  }

  return Array.from(ids).filter(Boolean);
}

async function markMissionCompleteInDailyStore(rawMissionId: string) {
  const missionIds = normalizeMissionIds(rawMissionId);
  if (!missionIds.length) return;

  const raw = await AsyncStorage.getItem(DAILY_MISSIONS_KEY);
  const todayList = parseStoredDaily(raw);
  if (!todayList.length) return;

  const now = Date.now();
  let changed = false;

  const next = todayList.map((item) => {
    if (!missionIds.includes(String(item.id ?? "").trim())) {
      return item;
    }

    changed = true;

    return {
      ...item,
      status: "done" as const,
      startedAt: item.startedAt ?? now,
      completedAt: item.completedAt ?? now,
    };
  });

  if (!changed) return;

  const payload = saveShapeFromExisting(raw, next);
  await AsyncStorage.setItem(DAILY_MISSIONS_KEY, payload);
}

export default function MissionPreviewScreen() {
  const router = useRouter();
  const params = useLocalSearchParams() as any;

  const task = useMemo(() => {
    return cleanText(params?.task ?? params?.t ?? params?.title ?? "Mission", 140) || "Mission";
  }, [params?.task, params?.t, params?.title]);

  const mode = useMemo(
    () => normalizeMode(params?.mode ?? params?.m ?? "routine"),
    [params?.mode, params?.m]
  );

  const kid = useMemo(
    () => safeKid(params),
    [params?.kidName, params?.name, params?.kidAge, params?.age]
  );

  const source = useMemo(() => cleanText(params?.source ?? "app", 40), [params?.source]);
  const missionId = useMemo(() => cleanText(params?.missionId ?? "", 80), [params?.missionId]);

  // ✅ If a routine-linked mission somehow lands here, forward it to the real routine player.
  const routineId = useMemo(() => cleanText(params?.routineId ?? "", 80), [params?.routineId]);
  const startStepId = useMemo(() => cleanText(params?.startStepId ?? "", 80), [params?.startStepId]);
  const startStepIndex = useMemo(
    () => cleanText(params?.startStepIndex ?? "", 20),
    [params?.startStepIndex]
  );

  // ✅ IMPORTANT: forces MissionPlayer to remount when mission changes
  const playerKey = useMemo(() => {
    return `${task}__${mode}__${kid.name}__${kid.age}__${source}__${missionId}`;
  }, [task, mode, kid.name, kid.age, source, missionId]);

  const [script, setScript] = useState<MissionScript | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  // ✅ Redirect routine-linked traffic to the real routine player
  useEffect(() => {
    if (!routineId) return;

    setRedirecting(true);

    router.replace({
      pathname: "/routines/player",
      params: {
        routineId,
        startStepId,
        startStepIndex,
        source: source || "mission.preview.redirect",
        dailyMissionId: missionId || "",
      },
    } as any);
  }, [router, routineId, startStepId, startStepIndex, source, missionId]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (routineId) return;

      try {
        setErr(null);
        setScript(null);

        const s = await buildMissionScriptServerFirst(task, mode, kid, {
          durationSecHint: 60,
          locale: "en",
          serverMode: "auto" as any,
        });

        if (cancelled) return;
        setScript(s);
      } catch (e: any) {
        if (cancelled) return;
        setErr(cleanText(e?.message ?? "Failed to load mission.", 180));
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [task, mode, kid.name, kid.age, routineId]);

  if (redirecting) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.h1}>Opening routine…</Text>
          <Text style={styles.p}>Taking you to the assigned caregiver step.</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!script && !err) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.h1}>Loading mission…</Text>
          <Text style={styles.p}>{task}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (err) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.h1}>Mission couldn’t load</Text>
          <Text style={styles.p}>{err}</Text>
          <Text style={styles.pSmall}>Go back and try again.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <MissionPlayer
        key={playerKey}
        script={{
          ...script!,
          task,
          mode,
          kid,
          autoSpeak: true,
          from: script?.from ?? "server",
          source,
          missionId,
        } as any}
        onClose={async (reason) => {
          if (reason === "complete" && !routineId && missionId) {
            await markMissionCompleteInDailyStore(missionId);
          }

          router.back();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 18 },
  h1: { marginTop: 10, fontSize: 18, fontWeight: "900", color: "#111827" },
  p: { marginTop: 6, color: "#374151", fontWeight: "700", textAlign: "center" },
  pSmall: { marginTop: 10, color: "#6b7280", fontWeight: "700", textAlign: "center" },
});