import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { Alert, Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import {
  clearPendingAppAccessExpiryNotice,
  getActiveAppAccessSummary,
  loadPendingAppAccessExpiryNotice,
  pruneExpiredAppAccess,
  type AppAccessGrant,
} from "../../domain/appAccess";
import type { MissionScheduleAppKey } from "../../domain/missionScheduler";

async function tryOpen(url: string) {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

async function openApp(appUrl: string, webUrl: string, label: string) {
  const ok = await tryOpen(appUrl);
  if (ok) return;

  const okWeb = await tryOpen(webUrl);
  if (okWeb) return;

  Alert.alert("Can't open", `I couldn't open ${label} right now.`);
}

type TrustedApp = {
  key: MissionScheduleAppKey;
  title: string;
  sub: string;
  appUrl: string;
  webUrl: string;
};

const TRUSTED_APPS: TrustedApp[] = [
  {
    key: "youtube",
    title: "YouTube",
    sub: "Open YouTube",
    appUrl: "youtube://www.youtube.com",
    webUrl: "https://www.youtube.com",
  },
  {
    key: "roblox",
    title: "Roblox",
    sub: "Open Roblox",
    appUrl: "roblox://",
    webUrl: "https://www.roblox.com",
  },
  {
    key: "spotify",
    title: "Music",
    sub: "Open Spotify",
    appUrl: "spotify://",
    webUrl: "https://open.spotify.com",
  },
  {
    key: "calm_music",
    title: "Calm Music",
    sub: "Open a calming playlist/search",
    appUrl: "youtube://www.youtube.com/results?search_query=calming+music",
    webUrl: "https://www.youtube.com/results?search_query=calming+music",
  },
];

function formatRemaining(ms: number) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  if (minutes <= 0) return `${seconds}s left`;
  return `${minutes}m ${String(seconds).padStart(2, "0")}s left`;
}

export default function PlayTab() {
  const router = useRouter();
  const [activeGrants, setActiveGrants] = useState<AppAccessGrant[]>([]);
  const [now, setNow] = useState(Date.now());
  const reentryNoticeIdRef = useRef<string | null>(null);

  const refreshAccess = useCallback(async () => {
    await pruneExpiredAppAccess();
    const pendingNotice = await loadPendingAppAccessExpiryNotice();
    const summary = await getActiveAppAccessSummary();
    setActiveGrants(summary.grants);
    setNow(summary.now);

    if (pendingNotice && pendingNotice.id !== reentryNoticeIdRef.current) {
      reentryNoticeIdRef.current = pendingNotice.id;
      await clearPendingAppAccessExpiryNotice();
      router.push({
        pathname: "/play-reentry",
        params: {
          apps: pendingNotice.appKeys.join(","),
          minutes: String(pendingNotice.minutes),
          expiredAt: String(pendingNotice.expiredAt),
          scheduleId: pendingNotice.scheduleId ?? "",
          routineId: pendingNotice.routineId ?? "",
        },
      } as any);
    }
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      refreshAccess();
      const id = setInterval(() => {
        refreshAccess();
      }, 1000);
      return () => clearInterval(id);
    }, [refreshAccess])
  );

  const grantByApp = useMemo(() => {
    const map = new Map<MissionScheduleAppKey, AppAccessGrant>();
    for (const grant of activeGrants) {
      for (const appKey of grant.appKeys) {
        const existing = map.get(appKey);
        if (!existing || existing.expiresAt < grant.expiresAt) {
          map.set(appKey, grant);
        }
      }
    }
    return map;
  }, [activeGrants]);

  const unlockedCount = grantByApp.size;
  const nextExpiry = activeGrants.length
    ? Math.max(...activeGrants.map((grant) => grant.expiresAt))
    : 0;

  const onPressApp = async (app: TrustedApp) => {
    const grant = grantByApp.get(app.key);
    if (!grant || grant.expiresAt <= now) {
      Alert.alert(
        "Locked for now",
        "Finish your scheduled Yimma mission first, then this app will unlock for the caregiver-set time."
      );
      return;
    }

    await openApp(app.appUrl, app.webUrl, app.title);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Play</Text>
      <Text style={styles.sub}>
        Trusted apps unlock after scheduled mission completion and close again when the caregiver-set time runs out.
      </Text>

      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>
          {unlockedCount > 0 ? `${unlockedCount} app${unlockedCount === 1 ? "" : "s"} unlocked` : "No apps unlocked yet"}
        </Text>
        <Text style={styles.statusSub}>
          {nextExpiry > now
            ? `Current access window: ${formatRemaining(nextExpiry - now)}`
            : "Complete a scheduled mission to open trusted apps."}
        </Text>
      </View>

      {TRUSTED_APPS.map((app) => {
        const grant = grantByApp.get(app.key);
        const unlocked = Boolean(grant && grant.expiresAt > now);
        return (
          <TouchableOpacity
            key={app.key}
            style={[styles.card, unlocked ? styles.cardUnlocked : styles.cardLocked]}
            onPress={() => onPressApp(app)}
            activeOpacity={0.85}
          >
            <View style={styles.cardTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{app.title}</Text>
                <Text style={styles.cardSub}>{app.sub}</Text>
              </View>
              <View style={[styles.lockPill, unlocked ? styles.lockPillOn : styles.lockPillOff]}>
                <Text style={[styles.lockPillText, unlocked ? styles.lockPillTextOn : styles.lockPillTextOff]}>
                  {unlocked ? "Unlocked" : "Locked"}
                </Text>
              </View>
            </View>
            <Text style={styles.accessMeta}>
              {unlocked && grant
                ? `Time left: ${formatRemaining(grant.expiresAt - now)}`
                : "Finish the matching scheduled mission to unlock access."}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB", padding: 16, gap: 12 },
  title: { fontSize: 24, fontWeight: "900", color: "#111827" },
  sub: { color: "#6B7280", fontWeight: "700", lineHeight: 18 },
  statusCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  statusTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  statusSub: { marginTop: 4, color: "#6B7280", fontWeight: "700" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  cardLocked: {
    opacity: 0.88,
  },
  cardUnlocked: {
    borderColor: "#86EFAC",
    backgroundColor: "#F0FDF4",
  },
  cardTopRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  cardTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  cardSub: { marginTop: 4, color: "#6B7280", fontWeight: "700" },
  accessMeta: {
    marginTop: 10,
    color: "#4B5563",
    fontWeight: "700",
  },
  lockPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  lockPillOn: {
    backgroundColor: "#DCFCE7",
    borderColor: "#86EFAC",
  },
  lockPillOff: {
    backgroundColor: "#F3F4F6",
    borderColor: "#D1D5DB",
  },
  lockPillText: {
    fontSize: 12,
    fontWeight: "900",
  },
  lockPillTextOn: {
    color: "#166534",
  },
  lockPillTextOff: {
    color: "#4B5563",
  },
});

