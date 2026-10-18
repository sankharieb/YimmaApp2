// app/story/library/cartoon/[id].tsx
// ✅ FULL FILE — Cartoon Player
// ✅ Plays saved cartoon collections scene by scene
// ✅ FIX: renders real saved drawing strokes when imageUri does not exist
// ✅ Keeps current Library / Seed / Preview / Story flow working
// ✅ Keeps image-first playback stable for draw → animation story flow

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Path } from "react-native-svg";

type CartoonPiece = {
  id: string;
  title: string;
  subtitle?: string;
  imageUri?: string;
  prompt?: string;
  raw?: any;
};

type CartoonCollection = {
  id: string;
  title: string;
  subtitle?: string;
  createdAt?: number | string;
  pieces: CartoonPiece[];
  raw?: any;
};

type RenderStroke = {
  id: string;
  color: string;
  width: number;
  path: Array<[number, number]>;
};

const POSSIBLE_COLLECTION_KEYS = [
  "yimma_cartoon_collections",
  "yimma_story_cartoon_collections",
  "yimma_story_collections",
  "story_cartoon_collections",
  "cartoon_collections",
];

function firstString(value: unknown): string {
  if (Array.isArray(value)) return typeof value[0] === "string" ? value[0] : "";
  return typeof value === "string" ? value : "";
}

function safeString(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : fallback;
}

function safeId(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number") return String(value);
  return fallback;
}

function normalizePiece(raw: any, index: number): CartoonPiece {
  const imageUri =
    safeString(raw?.imageUri) ||
    safeString(raw?.uri) ||
    safeString(raw?.drawingUri) ||
    safeString(raw?.thumbnailUri) ||
    safeString(raw?.previewUri) ||
    safeString(raw?.sourceUri) ||
    undefined;

  const title =
    safeString(raw?.title) ||
    safeString(raw?.label) ||
    safeString(raw?.name) ||
    safeString(raw?.type) ||
    safeString(raw?.category) ||
    `Drawing ${index + 1}`;

  const subtitle =
    safeString(raw?.subtitle) ||
    safeString(raw?.description) ||
    safeString(raw?.storyPrompt) ||
    safeString(raw?.prompt) ||
    undefined;

  return {
    id: safeId(raw?.id, `piece-${index}`),
    title,
    subtitle,
    imageUri,
    prompt: safeString(raw?.prompt) || safeString(raw?.storyPrompt) || undefined,
    raw,
  };
}

function extractRawPieces(rawCollection: any): any[] {
  if (!rawCollection || typeof rawCollection !== "object") return [];

  const directCandidates = [
    rawCollection.pieces,
    rawCollection.items,
    rawCollection.drawings,
    rawCollection.selectedDrawings,
    rawCollection.scenes,
    rawCollection.assets,
    rawCollection.elements,
  ];

  for (const candidate of directCandidates) {
    if (Array.isArray(candidate) && candidate.length > 0) {
      return candidate;
    }
  }

  return [];
}

function normalizeCollection(raw: any): CartoonCollection {
  const rawPieces = extractRawPieces(raw);
  const pieces = rawPieces.map((piece, index) => normalizePiece(piece, index));

  const title =
    safeString(raw?.title) ||
    safeString(raw?.name) ||
    safeString(raw?.label) ||
    (pieces.length > 0 ? "My Cartoon" : "Cartoon");

  const subtitle =
    safeString(raw?.subtitle) ||
    safeString(raw?.description) ||
    safeString(raw?.storySeed) ||
    undefined;

  return {
    id: safeId(raw?.id, "unknown-cartoon"),
    title,
    subtitle,
    createdAt: raw?.createdAt ?? raw?.updatedAt ?? raw?.timestamp,
    pieces,
    raw,
  };
}

function findCollectionById(
  value: any,
  targetId: string
): CartoonCollection | null {
  if (!value) return null;

  const searchInArray = (items: any[]): CartoonCollection | null => {
    const found = items.find((item) => safeId(item?.id, "") === targetId);
    return found ? normalizeCollection(found) : null;
  };

  if (Array.isArray(value)) {
    return searchInArray(value);
  }

  if (typeof value === "object") {
    if (safeId(value?.id, "") === targetId) {
      return normalizeCollection(value);
    }

    const objectValues = Object.values(value);
    for (const entry of objectValues) {
      if (Array.isArray(entry)) {
        const result = searchInArray(entry);
        if (result) return result;
      } else if (
        entry &&
        typeof entry === "object" &&
        safeId((entry as any)?.id, "") === targetId
      ) {
        return normalizeCollection(entry);
      }
    }
  }

  return null;
}

async function loadCollectionFromStorage(
  targetId: string
): Promise<CartoonCollection | null> {
  for (const key of POSSIBLE_COLLECTION_KEYS) {
    try {
      const rawValue = await AsyncStorage.getItem(key);
      if (!rawValue) continue;

      const parsed = JSON.parse(rawValue);
      const match = findCollectionById(parsed, targetId);
      if (match) return match;
    } catch {
      // keep searching
    }
  }

  return null;
}

function buildSceneLine(piece: CartoonPiece, index: number, total: number): string {
  const title = piece.title || `Scene ${index + 1}`;
  const extra = piece.subtitle || piece.prompt || "";

  if (index === 0) {
    return extra
      ? `${title} opens the story. ${extra}`
      : `${title} opens the story.`;
  }

  if (index === total - 1) {
    return extra
      ? `${title} helps bring the story to its ending. ${extra}`
      : `${title} helps bring the story to its ending.`;
  }

  return extra
    ? `${title} continues the story. ${extra}`
    : `${title} continues the story.`;
}

function getRenderableStrokes(piece: CartoonPiece | null): RenderStroke[] {
  const raw = piece?.raw;
  if (!raw || typeof raw !== "object") return [];

  if (Array.isArray(raw.strokes) && raw.strokes.length) {
    return raw.strokes
      .filter((s: any) => s && Array.isArray(s.path) && s.path.length)
      .map((s: any, index: number) => ({
        id: String(s?.id || `s_${index}`),
        color: String(s?.color || "#111827"),
        width: Number(s?.width || 8) || 8,
        path: Array.isArray(s?.path) ? s.path : [],
      }));
  }

  if (Array.isArray(raw.miniStrokes) && raw.miniStrokes.length) {
    return raw.miniStrokes
      .filter((s: any) => s && Array.isArray(s.path) && s.path.length)
      .map((s: any, index: number) => ({
        id: `ms_${index}`,
        color: String(s?.color || "#111827"),
        width:
          typeof s?.w === "number" ? Math.max(2, Math.round(6 + s.w * 6)) : 8,
        path: Array.isArray(s?.path) ? s.path : [],
      }));
  }

  return [];
}

function pointsToSvgPath(
  path: Array<[number, number]>,
  width: number,
  height: number
) {
  if (!path.length) return "";

  const pts = path.map(([x, y]) => ({
    x: Math.max(0, Math.min(1, x)) * width,
    y: Math.max(0, Math.min(1, y)) * height,
  }));

  if (pts.length === 1) {
    const p = pts[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.01} ${p.y + 0.01}`;
  }

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const n = pts[i + 1];
    const mx = (p.x + n.x) / 2;
    const my = (p.y + n.y) / 2;
    d += ` Q ${p.x} ${p.y} ${mx} ${my}`;
  }

  const last = pts[pts.length - 1];
  d += ` T ${last.x} ${last.y}`;
  return d;
}

function DrawingScene({
  piece,
  large,
}: {
  piece: CartoonPiece | null;
  large?: boolean;
}) {
  const strokes = useMemo(() => getRenderableStrokes(piece), [piece]);

  if (!piece) {
    return (
      <View style={large ? styles.stageFallback : styles.sceneThumbFallback}>
        <Text style={large ? styles.stageFallbackEmoji : styles.sceneThumbFallbackEmoji}>
          🎨
        </Text>
        {large ? (
          <Text style={styles.stageFallbackText}>Story scene player</Text>
        ) : null}
      </View>
    );
  }

  if (piece.imageUri) {
    return (
      <Image
        source={{ uri: piece.imageUri }}
        style={large ? styles.stageImage : styles.sceneThumb}
        resizeMode="contain"
      />
    );
  }

  if (!strokes.length) {
    return (
      <View style={large ? styles.stageFallback : styles.sceneThumbFallback}>
        <Text style={large ? styles.stageFallbackEmoji : styles.sceneThumbFallbackEmoji}>
          🎨
        </Text>
        {large ? (
          <Text style={styles.stageFallbackText}>Story scene player</Text>
        ) : null}
      </View>
    );
  }

  const width = large ? 320 : 148;
  const height = large ? 240 : 112;

  return (
    <View style={large ? styles.stageDrawWrap : styles.sceneDrawWrap}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
        {strokes.map((stroke) => {
          const d = pointsToSvgPath(stroke.path, width, height);
          if (!d) return null;

          const strokeWidth = large
            ? Math.max(2.5, Math.min(10, stroke.width * 0.42))
            : Math.max(1.4, Math.min(5, stroke.width * 0.22));

          return (
            <Path
              key={stroke.id}
              d={d}
              stroke={stroke.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          );
        })}
      </Svg>
    </View>
  );
}

export default function CartoonPlayerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();

  const collectionId = useMemo(() => firstString(params?.id), [params]);

  const [loading, setLoading] = useState(true);
  const [collection, setCollection] = useState<CartoonCollection | null>(null);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);

  const fadeAnim = useRef(new Animated.Value(1)).current;

  const load = useCallback(async () => {
    if (!collectionId) {
      setCollection(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const found = await loadCollectionFromStorage(collectionId);
    setCollection(found);
    setSceneIndex(0);
    setLoading(false);
  }, [collectionId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const pieces = collection?.pieces ?? [];
  const totalScenes = pieces.length;
  const currentPiece = pieces[sceneIndex] ?? null;

  const runTransition = useCallback(() => {
    fadeAnim.setValue(0.3);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 260,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const goPrev = useCallback(() => {
    if (!pieces.length) return;
    setSceneIndex((prev) => {
      const next = prev - 1 < 0 ? pieces.length - 1 : prev - 1;
      return next;
    });
    runTransition();
  }, [pieces.length, runTransition]);

  const goNext = useCallback(() => {
    if (!pieces.length) return;
    setSceneIndex((prev) => {
      const next = prev + 1 >= pieces.length ? 0 : prev + 1;
      return next;
    });
    runTransition();
  }, [pieces.length, runTransition]);

  const jumpToScene = useCallback(
    (index: number) => {
      if (index < 0 || index >= pieces.length) return;
      setSceneIndex(index);
      runTransition();
    },
    [pieces.length, runTransition]
  );

  useEffect(() => {
    if (!autoPlay || pieces.length <= 1) return;

    const t = setInterval(() => {
      setSceneIndex((prev) => {
        const next = prev + 1 >= pieces.length ? 0 : prev + 1;
        return next;
      });
      runTransition();
    }, 2600);

    return () => clearInterval(t);
  }, [autoPlay, pieces.length, runTransition]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" />
          <Text style={styles.loadingText}>Loading cartoon player...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!collection) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerWrap}>
          <Text style={styles.errorTitle}>Cartoon not found</Text>
          <Text style={styles.errorText}>
            This cartoon collection could not be loaded.
          </Text>

          <Pressable
            style={styles.primaryButton}
            onPress={() => router.replace("/story/library" as any)}
          >
            <Text style={styles.primaryButtonText}>Back to Library</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <Pressable style={styles.topBtn} onPress={() => router.back()}>
            <Text style={styles.topBtnText}>Back</Text>
          </Pressable>

          <Pressable
            style={styles.topBtn}
            onPress={() => router.push(`/story/${collection.id}`)}
          >
            <Text style={styles.topBtnText}>Story</Text>
          </Pressable>
        </View>

        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>Cartoon Player</Text>
          <Text style={styles.title}>{collection.title}</Text>

          {!!collection.subtitle && (
            <Text style={styles.subtitle}>{collection.subtitle}</Text>
          )}

          <View style={styles.metaRow}>
            <View style={styles.metaPill}>
              <Text style={styles.metaPillText}>{totalScenes} scenes</Text>
            </View>

            <View style={styles.metaPill}>
              <Text style={styles.metaPillText}>
                Scene {Math.min(sceneIndex + 1, Math.max(totalScenes, 1))}
              </Text>
            </View>
          </View>
        </View>

        <Animated.View style={[styles.stageCard, { opacity: fadeAnim }]}>
          <View style={styles.stageSky} />
          <View style={styles.stageHorizon} />
          <View style={styles.stageGround} />
          <View style={styles.stageSun} />

          <DrawingScene piece={currentPiece} large />

          <View style={styles.stageCaption}>
            <Text style={styles.stageCaptionTitle}>
              {currentPiece?.title ?? "Scene"}
            </Text>
            <Text style={styles.stageCaptionText}>
              {currentPiece
                ? buildSceneLine(currentPiece, sceneIndex, totalScenes)
                : "Your story scene appears here."}
            </Text>
          </View>
        </Animated.View>

        <View style={styles.controlsRow}>
          <Pressable style={styles.secondaryButton} onPress={goPrev}>
            <Text style={styles.secondaryButtonText}>Previous</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryButton}
            onPress={() => setAutoPlay((prev) => !prev)}
          >
            <Text style={styles.secondaryButtonText}>
              {autoPlay ? "Stop Auto" : "Auto Play"}
            </Text>
          </Pressable>

          <Pressable style={styles.primaryButtonWide} onPress={goNext}>
            <Text style={styles.primaryButtonText}>Next</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Scene sequence</Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.timelineRow}
          >
            {pieces.map((piece, index) => {
              const active = index === sceneIndex;

              return (
                <Pressable
                  key={piece.id || `scene-${index}`}
                  style={[styles.sceneChip, active && styles.sceneChipActive]}
                  onPress={() => jumpToScene(index)}
                >
                  <Text
                    style={[
                      styles.sceneChipNumber,
                      active && styles.sceneChipNumberActive,
                    ]}
                  >
                    {index + 1}
                  </Text>

                  <View style={styles.sceneMiniThumb}>
                    <DrawingScene piece={piece} />
                  </View>

                  <Text
                    style={[
                      styles.sceneChipTitle,
                      active && styles.sceneChipTitleActive,
                    ]}
                    numberOfLines={1}
                  >
                    {piece.title}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Current scene</Text>
          <Text style={styles.cardText}>
            {currentPiece
              ? buildSceneLine(currentPiece, sceneIndex, totalScenes)
              : "This collection is ready for playback."}
          </Text>
        </View>

        <View style={styles.actionStack}>
          <Pressable
            style={styles.secondaryButtonFull}
            onPress={() => router.push(`/story/seed?id=${collection.id}`)}
          >
            <Text style={styles.secondaryButtonText}>Edit Seed</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryButtonFull}
            onPress={() => router.push(`/story/preview?id=${collection.id}`)}
          >
            <Text style={styles.secondaryButtonText}>Open Preview</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryButtonFull}
            onPress={() => router.push(`/story/${collection.id}`)}
          >
            <Text style={styles.secondaryButtonText}>Open Story World</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F7F8FC",
  },
  container: {
    padding: 16,
    paddingBottom: 28,
    gap: 16,
  },
  centerWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: "#4B5563",
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 8,
    textAlign: "center",
  },
  errorText: {
    fontSize: 15,
    color: "#6B7280",
    textAlign: "center",
    marginBottom: 18,
  },
  topRow: {
    flexDirection: "row",
    gap: 10,
  },
  topBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  topBtnText: {
    fontWeight: "900",
    color: "#111827",
  },
  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: "#4F46E5",
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: "900",
    color: "#111827",
  },
  subtitle: {
    fontSize: 15,
    color: "#6B7280",
    marginTop: 6,
    fontWeight: "600",
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 14,
  },
  metaPill: {
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 10,
    marginTop: 8,
  },
  metaPillText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#4338CA",
  },
  stageCard: {
    height: 360,
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    position: "relative",
  },
  stageSky: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "48%",
    backgroundColor: "#BFDBFE",
  },
  stageHorizon: {
    position: "absolute",
    top: "48%",
    left: 0,
    right: 0,
    height: "20%",
    backgroundColor: "#93C5FD",
  },
  stageGround: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "32%",
    backgroundColor: "#34D399",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  stageSun: {
    position: "absolute",
    top: 28,
    right: 28,
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: "#FDE68A",
  },
  stageImage: {
    position: "absolute",
    top: 22,
    left: 22,
    right: 22,
    bottom: 84,
    width: undefined,
    height: undefined,
  },
  stageDrawWrap: {
    position: "absolute",
    top: 22,
    left: 22,
    right: 22,
    bottom: 84,
    alignItems: "center",
    justifyContent: "center",
  },
  stageFallback: {
    position: "absolute",
    top: 22,
    left: 22,
    right: 22,
    bottom: 84,
    alignItems: "center",
    justifyContent: "center",
  },
  stageFallbackEmoji: {
    fontSize: 42,
    marginBottom: 10,
  },
  stageFallbackText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#374151",
  },
  stageCaption: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 12,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  stageCaptionTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 4,
  },
  stageCaptionText: {
    fontSize: 14,
    lineHeight: 20,
    color: "#4B5563",
    fontWeight: "600",
  },
  controlsRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 10,
  },
  cardText: {
    fontSize: 15,
    lineHeight: 23,
    color: "#4B5563",
  },
  timelineRow: {
    paddingRight: 4,
  },
  sceneChip: {
    width: 132,
    borderRadius: 16,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 12,
    marginRight: 10,
  },
  sceneChipActive: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  sceneChipNumber: {
    fontSize: 12,
    fontWeight: "900",
    color: "#6B7280",
    marginBottom: 8,
  },
  sceneChipNumberActive: {
    color: "#4338CA",
  },
  sceneMiniThumb: {
    width: "100%",
    height: 84,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 8,
  },
  sceneDrawWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sceneThumb: {
    width: "100%",
    height: "100%",
  },
  sceneThumbFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sceneThumbFallbackEmoji: {
    fontSize: 28,
  },
  sceneChipTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#111827",
  },
  sceneChipTitleActive: {
    color: "#312E81",
  },
  actionStack: {
    gap: 10,
  },
  primaryButton: {
    backgroundColor: "#4F46E5",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonWide: {
    flex: 1,
    backgroundColor: "#4F46E5",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  secondaryButtonFull: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  secondaryButtonText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "800",
  },
});