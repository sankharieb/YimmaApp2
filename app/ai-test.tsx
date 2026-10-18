import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image as RNImage,
  NativeModules,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

const DEFAULT_TIMEOUT_MS = 12000;
const POLL_INTERVAL_MS = 800;
const POLL_TIMEOUT_MS = 45000;

type FetchResult =
  | { ok: true; status: number; body: any }
  | { ok: false; status: number; body: any };

type MediaMode = "bundled" | "poster" | "first-frame" | "sequence" | "mp4";
type MediaSource = "remote" | "local";

type MediaBundle = {
  posterUrl: string;
  clipUrl: string;
  frameUrls: string[];
  frameDurationMs: number;
};

type MediaState = {
  remote: MediaBundle | null;
  local: MediaBundle | null;
  jobId: string;
  status: string;
  error: string;
};

const RAINBOW_FIXTURE = {
  mode: "playful",
  theme: "confidence",
  age: 6,
  name: "Michel",
  drawing: {
    subjectGuess: "rainbow",
    recognizedSubjects: ["rainbow", "cloud", "sun"],
    strokes: [
      {
        color: "#111111",
        w: 4,
        path: [
          [0.16, 0.58],
          [0.2, 0.44],
          [0.28, 0.33],
          [0.42, 0.26],
          [0.58, 0.26],
          [0.72, 0.31],
          [0.84, 0.44],
          [0.9, 0.59],
        ],
      },
      {
        color: "#2563EB",
        w: 4,
        path: [
          [0.18, 0.63],
          [0.24, 0.47],
          [0.36, 0.38],
          [0.5, 0.34],
          [0.66, 0.37],
          [0.8, 0.49],
          [0.88, 0.62],
        ],
      },
      {
        color: "#22C55E",
        w: 4,
        path: [
          [0.32, 0.72],
          [0.38, 0.53],
          [0.48, 0.43],
          [0.58, 0.43],
          [0.68, 0.56],
          [0.74, 0.72],
        ],
      },
      {
        color: "#F59E0B",
        w: 4,
        path: [
          [0.44, 0.72],
          [0.5, 0.58],
          [0.62, 0.5],
          [0.74, 0.5],
          [0.84, 0.6],
          [0.9, 0.68],
        ],
      },
      {
        color: "#EC4899",
        w: 4,
        path: [
          [0.39, 0.64],
          [0.45, 0.54],
          [0.55, 0.5],
          [0.67, 0.52],
          [0.79, 0.61],
          [0.84, 0.69],
        ],
      },
    ],
  },
};

const BUNDLED_PROOF_IMAGE = require("../assets/images/icon.png");

function deriveExpoServerUrl() {
  const explicitStoryUrl =
    process.env.EXPO_PUBLIC_YIMMA_STORY_SERVER_URL?.trim() || "";
  if (explicitStoryUrl) return explicitStoryUrl;

  const sourceCodeScriptUrl =
    (NativeModules as any)?.SourceCode?.scriptURL ||
    (NativeModules as any)?.SourceCode?.scriptUrl ||
    "";
  const hostCandidates = [
    (Constants.expoConfig as any)?.hostUri,
    (Constants.expoConfig as any)?.extra?.expoClient?.hostUri,
    (Constants as any)?.manifest2?.extra?.expoClient?.hostUri,
    (Constants as any)?.manifest?.debuggerHost,
    (Constants as any)?.expoGoConfig?.debuggerHost,
    (Constants as any)?.linkingUri,
    (Constants as any)?.experienceUrl,
    sourceCodeScriptUrl,
  ]
    .map((value) =>
      String(value || "")
        .trim()
        .replace(/^[a-z]+:\/\//i, "")
        .split("/")[0]
        .split(":")[0]
        .trim()
    )
    .filter(Boolean);
  const host =
    hostCandidates.find(
      (value) => !["127.0.0.1", "localhost", "0.0.0.0"].includes(String(value || "").toLowerCase())
    ) || hostCandidates[0] || "";
  if (!host) return "";
  return `http://${host}:3333`;
}

function normalizeManualServerUrl(value: string) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let normalized = raw;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `http://${normalized}`;
  }
  normalized = normalized.replace(/\/+$/, "");
  try {
    const parsed = new URL(normalized);
    if ((!parsed.port || parsed.port === "") && (!parsed.pathname || parsed.pathname === "/")) {
      parsed.port = "3333";
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return normalized;
  }
}

function remapLoopbackUrl(url: string, fallbackBaseUrl: string) {
  const candidate = String(url || "").trim();
  const fallback = String(fallbackBaseUrl || "").trim();
  if (!candidate || !fallback) return candidate;
  try {
    const parsed = new URL(candidate);
    if (!["127.0.0.1", "localhost", "0.0.0.0"].includes(parsed.hostname)) {
      return candidate;
    }
    const fallbackParsed = new URL(fallback);
    parsed.hostname = fallbackParsed.hostname;
    if (!parsed.port && fallbackParsed.port) parsed.port = fallbackParsed.port;
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return candidate;
  }
}

function buildServerUrlCandidates(primary: string, fallback: string) {
  const explicit = normalizeManualServerUrl(primary);
  const derived = deriveExpoServerUrl();
  const normalizedFallback = normalizeManualServerUrl(fallback);
  const values = [explicit, derived, normalizedFallback]
    .filter(Boolean)
    .map((value, index, arr) =>
      index === 0 ? value : remapLoopbackUrl(value, arr[0] || value)
    );
  return Array.from(new Set(values.filter(Boolean)));
}

async function postJsonWithTimeout(url: string, body: any, ms = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: any = text;
    try {
      parsed = JSON.parse(text);
    } catch {}
    return res.ok
      ? ({ ok: true, status: res.status, body: parsed } as const)
      : ({ ok: false, status: res.status, body: parsed } as const);
  } catch (error: any) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "network_error",
        message: String(error?.message || error || "Network request failed."),
      },
    } as const;
  } finally {
    clearTimeout(timeout);
  }
}

async function getJson(url: string) {
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    const text = await res.text();
    let parsed: any = text;
    try {
      parsed = JSON.parse(text);
    } catch {}
    return res.ok
      ? ({ ok: true, status: res.status, body: parsed } as const)
      : ({ ok: false, status: res.status, body: parsed } as const);
  } catch (error: any) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "network_error",
        message: String(error?.message || error || "Network request failed."),
      },
    } as const;
  }
}

async function cacheMediaUrl(url: string) {
  const remoteUrl = String(url || "").trim();
  if (!remoteUrl) return "";
  const cacheRoot = FileSystem.cacheDirectory;
  if (!cacheRoot) return remoteUrl;
  const mediaDir = `${cacheRoot.replace(/\/+$/, "")}/ai-media-test`;
  try {
    await FileSystem.makeDirectoryAsync(mediaDir, { intermediates: true });
  } catch {}
  const safeName = encodeURIComponent(
    remoteUrl.split("/").pop() || `asset-${Date.now()}`
  );
  const localPath = `${mediaDir}/${safeName}`;
  try {
    const info = await FileSystem.getInfoAsync(localPath);
    if (info.exists) return localPath;
  } catch {}
  try {
    const downloaded = await FileSystem.downloadAsync(remoteUrl, localPath);
    return downloaded.uri || remoteUrl;
  } catch {
    return remoteUrl;
  }
}

async function cacheBundle(bundle: MediaBundle) {
  const [posterUrl, clipUrl, frameUrls] = await Promise.all([
    bundle.posterUrl ? cacheMediaUrl(bundle.posterUrl) : Promise.resolve(""),
    bundle.clipUrl ? cacheMediaUrl(bundle.clipUrl) : Promise.resolve(""),
    bundle.frameUrls.length
      ? Promise.all(bundle.frameUrls.map((url) => cacheMediaUrl(url)))
      : Promise.resolve([] as string[]),
  ]);
  return {
    posterUrl: posterUrl || bundle.posterUrl,
    clipUrl: clipUrl || bundle.clipUrl,
    frameUrls: frameUrls.length ? frameUrls : bundle.frameUrls,
    frameDurationMs: bundle.frameDurationMs,
  };
}

function extractBundle(body: any, baseUrl: string): MediaBundle | null {
  const payload =
    body?.result && typeof body.result === "object" ? body.result : body;
  const output =
    payload?.output && typeof payload.output === "object" ? payload.output : payload;
  const animationPlan =
    output?.animationPlan && typeof output.animationPlan === "object"
      ? output.animationPlan
      : null;
  if (!animationPlan) return null;
  const clip =
    animationPlan.clip && typeof animationPlan.clip === "object"
      ? animationPlan.clip
      : {};
  const frameUrls = Array.isArray(clip.frameUrls)
    ? clip.frameUrls
        .map((value: any) => remapLoopbackUrl(String(value || "").trim(), baseUrl))
        .filter(Boolean)
    : [];
  return {
    posterUrl: remapLoopbackUrl(
      String(animationPlan.posterUrl || clip.posterUrl || "").trim(),
      baseUrl
    ),
    clipUrl: remapLoopbackUrl(
      String(animationPlan.clipUrl || clip.clipUrl || "").trim(),
      baseUrl
    ),
    frameUrls,
    frameDurationMs: Math.max(70, Number(clip.frameDurationMs || 120)),
  };
}

function safeStringify(value: any) {
  try {
    if (typeof value === "string") return value;
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export default function AITestHidden() {
  const SERVER_URL = deriveExpoServerUrl();
  const [busy, setBusy] = useState(false);
  const [serverInfo, setServerInfo] = useState("");
  const [media, setMedia] = useState<MediaState>({
    remote: null,
    local: null,
    jobId: "",
    status: "idle",
    error: "",
  });
  const [mode, setMode] = useState<MediaMode>("poster");
  const [source, setSource] = useState<MediaSource>("remote");
  const [sequenceIndex, setSequenceIndex] = useState(0);
  const [sequencePlaying, setSequencePlaying] = useState(false);
  const [sequenceRunNonce, setSequenceRunNonce] = useState(0);
  const [posterStatus, setPosterStatus] = useState("idle");
  const [firstFrameStatus, setFirstFrameStatus] = useState("idle");
  const [sequenceStatus, setSequenceStatus] = useState("idle");
  const [mp4Status, setMp4Status] = useState("idle");

  const activeBundle =
    source === "local" && media.local ? media.local : media.remote;

  const firstFrameUrl = activeBundle?.frameUrls?.[0] || "";
  const sequenceFrameUrl =
    activeBundle?.frameUrls?.[
      Math.max(
        0,
        Math.min(sequenceIndex, Math.max(0, (activeBundle?.frameUrls?.length || 1) - 1))
      )
    ] || "";
  const mp4SourceUri = mode === "mp4" ? String(activeBundle?.clipUrl || "").trim() : "";
  const activeRenderUri =
    mode === "bundled"
      ? "bundled://assets/images/icon.png"
      : mode === "poster"
      ? String(activeBundle?.posterUrl || "")
      : mode === "first-frame"
        ? String(firstFrameUrl || "")
        : mode === "sequence"
          ? String(sequenceFrameUrl || "")
          : String(mp4SourceUri || "");
  const activeRenderStatus =
    mode === "bundled"
      ? "bundled-image"
      : mode === "poster"
      ? posterStatus
      : mode === "first-frame"
        ? firstFrameStatus
        : mode === "sequence"
          ? sequenceStatus
          : mp4Status;
  const mp4Player = useVideoPlayer(
    mp4SourceUri ? { uri: mp4SourceUri } : null,
    (player) => {
      player.loop = false;
      player.pause();
    }
  );

  const sequenceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setServerInfo(buildServerUrlCandidates(SERVER_URL, SERVER_URL).join("\n"));
  }, [SERVER_URL]);

  useEffect(() => {
    if (mode !== "sequence") {
      setSequencePlaying(false);
      if (sequenceTimerRef.current) {
        clearInterval(sequenceTimerRef.current);
        sequenceTimerRef.current = null;
      }
      return;
    }
    if (!activeBundle?.frameUrls?.length) return;
    setSequenceIndex(0);
    setSequencePlaying(true);
    setSequenceStatus("playing");
    if (sequenceTimerRef.current) {
      clearInterval(sequenceTimerRef.current);
      sequenceTimerRef.current = null;
    }
    sequenceTimerRef.current = setInterval(() => {
      setSequenceIndex((prev) => {
        const next = prev + 1;
        if (!activeBundle.frameUrls.length || next >= activeBundle.frameUrls.length) {
          if (sequenceTimerRef.current) {
            clearInterval(sequenceTimerRef.current);
            sequenceTimerRef.current = null;
          }
          setSequencePlaying(false);
          setSequenceStatus("ended");
          return prev;
        }
        return next;
      });
    }, activeBundle.frameDurationMs);
    return () => {
      if (sequenceTimerRef.current) {
        clearInterval(sequenceTimerRef.current);
        sequenceTimerRef.current = null;
      }
    };
  }, [mode, activeBundle?.frameUrls, activeBundle?.frameDurationMs, sequenceRunNonce]);

  useEffect(() => {
    if (mode !== "mp4" || !mp4SourceUri) return;
    setMp4Status("starting");
    try {
      mp4Player.pause();
    } catch {}
    try {
      mp4Player.currentTime = 0;
    } catch {}
    try {
      mp4Player.play();
    } catch (error: any) {
      setMp4Status(`play failed: ${String(error?.message || error)}`);
    }
  }, [mode, mp4SourceUri, mp4Player]);

  const pingServer = async () => {
    setBusy(true);
    try {
      const candidates = buildServerUrlCandidates(SERVER_URL, SERVER_URL);
      let last: FetchResult | null = null;
      for (const base of candidates) {
        const result = await getJson(`${base}/`);
        last = result;
        if (result.ok) {
          Alert.alert("Server OK", `${base}\n\n${safeStringify(result.body)}`);
          setBusy(false);
          return;
        }
      }
      Alert.alert("Server failed", safeStringify(last?.body || "No response"));
    } finally {
      setBusy(false);
    }
  };

  const loadRainbowMedia = async () => {
    setBusy(true);
    setMedia({
      remote: null,
      local: null,
      jobId: "",
      status: "creating rainbow job",
      error: "",
    });
    setPosterStatus("idle");
    setFirstFrameStatus("idle");
    setSequenceStatus("idle");
    setMp4Status("idle");

    try {
      const candidates = buildServerUrlCandidates(SERVER_URL, SERVER_URL);
      if (!candidates.length) {
        throw new Error("Server URL is not configured.");
      }

      let createResult: FetchResult | null = null;
      let chosenBase = candidates[0];
      for (const base of candidates) {
        const result = await postJsonWithTimeout(
          `${base}/v1/rainbow/jobs`,
          RAINBOW_FIXTURE,
          DEFAULT_TIMEOUT_MS
        );
        createResult = result;
        chosenBase = base;
        if (result.ok || result.status) break;
      }

      if (!createResult?.ok) {
        throw new Error(
          String(createResult?.body?.message || createResult?.body?.error || "Job create failed.")
        );
      }

      const jobId = String(createResult.body?.job?.id || "").trim();
      if (!jobId) throw new Error("Rainbow job did not return an id.");

      setMedia((prev) => ({ ...prev, jobId, status: "polling job" }));
      const startedAt = Date.now();
      while (Date.now() - startedAt < POLL_TIMEOUT_MS) {
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
        const statusResult = await getJson(`${chosenBase}/v1/rainbow/jobs/${encodeURIComponent(jobId)}`);
        if (!statusResult.ok) {
          throw new Error(
            String(statusResult.body?.message || statusResult.body?.error || "Status failed.")
          );
        }
        const status = String(statusResult.body?.job?.status || "").trim().toLowerCase();
        setMedia((prev) => ({ ...prev, status: `job: ${status}` }));
        if (status === "completed") {
          const result = await getJson(
            `${chosenBase}/v1/rainbow/jobs/${encodeURIComponent(jobId)}/result`
          );
          if (!result.ok) {
            throw new Error(
              String(result.body?.message || result.body?.error || "Result failed.")
            );
          }
          const remoteBundle = extractBundle(result.body, chosenBase);
          if (!remoteBundle) throw new Error("No media bundle in result.");
          const localBundle = await cacheBundle(remoteBundle);
          setMedia({
            remote: remoteBundle,
            local: localBundle,
            jobId,
            status: "ready",
            error: "",
          });
          setSource("remote");
          setMode("poster");
          Alert.alert("Rainbow media ready", `Job ${jobId} loaded.`);
          setBusy(false);
          return;
        }
        if (status === "failed") {
          throw new Error(
            String(statusResult.body?.job?.error || "Rainbow generation failed.")
          );
        }
      }

      throw new Error("Timed out waiting for rainbow result.");
    } catch (error: any) {
      const message = String(error?.message || error || "Rainbow media load failed.");
      setMedia({
        remote: null,
        local: null,
        jobId: "",
        status: "failed",
        error: message,
      });
      Alert.alert("Rainbow media failed", message);
    } finally {
      setBusy(false);
    }
  };

  const replayActiveMode = async () => {
    if (!activeBundle) return;
    if (mode === "sequence") {
      if (sequenceTimerRef.current) {
        clearInterval(sequenceTimerRef.current);
        sequenceTimerRef.current = null;
      }
      setSequenceIndex(0);
      setSequencePlaying(false);
      setSequenceStatus("restarting");
      setSequenceRunNonce((prev) => prev + 1);
      return;
    }
    if (mode === "mp4") {
      try {
        mp4Player.pause();
      } catch {}
      try {
        mp4Player.currentTime = 0;
      } catch {}
      try {
        mp4Player.play();
        setMp4Status("replay()");
      } catch (error: any) {
        setMp4Status(`replay failed: ${String(error?.message || error)}`);
      }
    }
  };

  const stage = useMemo(() => {
    if (mode === "bundled") {
      return (
        <RNImage
          source={BUNDLED_PROOF_IMAGE}
          style={styles.mediaFill}
          resizeMode="contain"
        />
      );
    }

    if (!activeBundle) {
      return <Text style={styles.stageHint}>Load rainbow media first.</Text>;
    }

    if (mode === "poster") {
      return (
        <RNImage
          source={{ uri: activeBundle.posterUrl }}
          style={styles.mediaFill}
          resizeMode="contain"
          onLoadStart={() => setPosterStatus("load-start")}
          onLoad={() => setPosterStatus("loaded")}
          onLoadEnd={() => setPosterStatus((prev) => (prev === "loaded" ? prev : "load-end"))}
          onError={(error) =>
            setPosterStatus(`error: ${safeStringify((error as any)?.nativeEvent || error)}`)
          }
        />
      );
    }

    if (mode === "first-frame") {
      return (
        <RNImage
          source={{ uri: firstFrameUrl }}
          style={styles.mediaFill}
          resizeMode="contain"
          onLoadStart={() => setFirstFrameStatus("load-start")}
          onLoad={() => setFirstFrameStatus("loaded")}
          onLoadEnd={() =>
            setFirstFrameStatus((prev) => (prev === "loaded" ? prev : "load-end"))
          }
          onError={(error) =>
            setFirstFrameStatus(`error: ${safeStringify((error as any)?.nativeEvent || error)}`)
          }
        />
      );
    }

    if (mode === "sequence") {
      return (
        <RNImage
          key={`${sequenceFrameUrl}:${sequenceIndex}`}
          source={{ uri: sequenceFrameUrl }}
          style={styles.mediaFill}
          resizeMode="contain"
          onLoadStart={() => {
            if (sequenceStatus !== "ended") setSequenceStatus("load-start");
          }}
          onLoad={() => {
            if (sequenceStatus !== "ended") setSequenceStatus("loaded");
          }}
          onLoadEnd={() => {
            if (sequenceStatus !== "ended") {
              setSequenceStatus((prev) => (prev === "loaded" ? prev : "load-end"));
            }
          }}
          onError={(error) =>
            setSequenceStatus(`error: ${safeStringify((error as any)?.nativeEvent || error)}`)
          }
        />
      );
    }

    return (
      <VideoView
        player={mp4Player}
        style={styles.mediaFill}
        contentFit="contain"
        surfaceType="textureView"
        useExoShutter={false}
        nativeControls={false}
        allowsPictureInPicture={false}
        onFirstFrameRender={() => setMp4Status("first frame rendered")}
      />
    );
  }, [
    activeBundle,
    firstFrameUrl,
    mode,
    mp4Player,
    sequenceFrameUrl,
    sequenceIndex,
    sequenceStatus,
  ]);

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.title}>AI Media Test</Text>
      <Text style={styles.sub}>
        Isolated render surface for rainbow media. No story flow. No fallback.
      </Text>

      <View style={styles.buttonRow}>
        <Pressable
          style={[styles.btn, busy && styles.btnDisabled]}
          onPress={pingServer}
          disabled={busy}
        >
          <Text style={styles.btnTxt}>PING</Text>
        </Pressable>
        <Pressable
          style={[styles.btn, busy && styles.btnDisabled]}
          onPress={loadRainbowMedia}
          disabled={busy}
        >
          <Text style={styles.btnTxt}>LOAD RAINBOW MEDIA</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Server candidates</Text>
        <Text style={styles.mono}>{serverInfo || "Not resolved"}</Text>
        <Text style={[styles.cardTitle, { marginTop: 12 }]}>Media status</Text>
        <Text style={styles.monoSmall}>
          {safeStringify({
            jobId: media.jobId,
            status: media.status,
            error: media.error || undefined,
            remote: media.remote
              ? {
                  poster: Boolean(media.remote.posterUrl),
                  clip: Boolean(media.remote.clipUrl),
                  frames: media.remote.frameUrls.length,
                }
              : null,
            local: media.local
              ? {
                  poster: Boolean(media.local.posterUrl),
                  clip: Boolean(media.local.clipUrl),
                  frames: media.local.frameUrls.length,
                }
              : null,
          })}
        </Text>
      </View>

      <View style={styles.buttonRow}>
        {(["remote", "local"] as MediaSource[]).map((value) => (
          <Pressable
            key={value}
            style={[styles.modeBtn, source === value && styles.modeBtnActive, !media[value] && styles.btnDisabled]}
            onPress={() => media[value] && setSource(value)}
            disabled={!media[value]}
          >
            <Text style={[styles.modeTxt, source === value && styles.modeTxtActive]}>
              {value.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.buttonWrap}>
        {(["bundled", "poster", "first-frame", "sequence", "mp4"] as MediaMode[]).map((value) => (
          <Pressable
            key={value}
            style={[styles.modeBtn, mode === value && styles.modeBtnActive]}
            onPress={() => setMode(value)}
          >
            <Text style={[styles.modeTxt, mode === value && styles.modeTxtActive]}>
              {value.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.stage}>
        {stage}
        <View pointerEvents="none" style={styles.stageOverlay}>
          <Text style={styles.stageOverlayTitle}>{`${source.toUpperCase()} • ${mode.toUpperCase()}`}</Text>
          <Text style={styles.stageOverlayStatus}>{activeRenderStatus}</Text>
          <Text numberOfLines={4} style={styles.stageOverlayUri}>
            {activeRenderUri || "no-uri"}
          </Text>
        </View>
      </View>

      <View style={styles.buttonRow}>
        <Pressable
          style={[styles.btn, !activeBundle && styles.btnDisabled]}
          onPress={replayActiveMode}
          disabled={!activeBundle}
        >
          <Text style={styles.btnTxt}>REPLAY ACTIVE MODE</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Render diagnostics</Text>
        <Text style={styles.monoSmall}>
          {safeStringify({
            mode,
            source,
            posterStatus,
            firstFrameStatus,
            sequenceStatus,
            sequenceIndex,
            sequencePlaying,
            mp4Status,
            posterUrl: activeBundle?.posterUrl || "",
            firstFrameUrl: firstFrameUrl || "",
            clipUrl: activeBundle?.clipUrl || "",
            frameCount: activeBundle?.frameUrls?.length || 0,
          })}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    padding: 20,
    paddingBottom: 48,
    backgroundColor: "#FFFFFF",
  },
  title: {
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
  },
  sub: {
    marginTop: 8,
    color: "#6B7280",
    fontWeight: "700",
  },
  buttonRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },
  buttonWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 16,
  },
  btn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnTxt: {
    color: "#FFFFFF",
    fontWeight: "900",
    textAlign: "center",
  },
  modeBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  modeBtnActive: {
    backgroundColor: "#111827",
  },
  modeTxt: {
    fontWeight: "900",
    color: "#374151",
  },
  modeTxtActive: {
    color: "#FFFFFF",
  },
  card: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    padding: 14,
  },
  cardTitle: {
    fontWeight: "900",
    color: "#111827",
  },
  mono: {
    marginTop: 8,
    fontFamily: "monospace",
    color: "#111827",
  },
  monoSmall: {
    marginTop: 8,
    fontFamily: "monospace",
    color: "#111827",
    fontSize: 12,
  },
  stage: {
    marginTop: 16,
    height: 360,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
  },
  mediaFill: {
    width: "100%",
    height: "100%",
    backgroundColor: "#111827",
  },
  stageHint: {
    color: "#6B7280",
    fontWeight: "800",
  },
  stageOverlay: {
    position: "absolute",
    left: 10,
    right: 10,
    bottom: 10,
    borderRadius: 12,
    backgroundColor: "rgba(15,23,42,0.82)",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  stageOverlayTitle: {
    color: "#F8FAFC",
    fontWeight: "900",
    fontSize: 12,
  },
  stageOverlayStatus: {
    marginTop: 4,
    color: "#FDE68A",
    fontWeight: "800",
    fontSize: 12,
  },
  stageOverlayUri: {
    marginTop: 4,
    color: "#CBD5E1",
    fontSize: 10,
    fontFamily: "monospace",
  },
});
