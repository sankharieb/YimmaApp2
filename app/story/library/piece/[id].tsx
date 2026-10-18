// app/story/library/piece/[id].tsx

import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Svg, { Path } from "react-native-svg";

import { deletePiece, listPieces, type StoryPiece } from "@data/pieces";
import {
  runMagicOffline,
  type InputStroke,
  type SubjectLabel,
} from "../../../../ai/magicPipeline";
import { routeScene } from "../../../../ai/sceneRouter";
import { guessSubject } from "../../../../ai/subjectLabeler";
import {
  getPreferredChildName,
  loadSharedChildProfile,
} from "../../../../domain/childProfileSpine";
import type { YimmaChildProfile } from "../../../../domain/coreSpine";
import AnimPlayer, {
  MiniMovie,
  MiniStroke,
} from "../../../../components/ui/AnimPlayer";

type PieceStroke = {
  id: string;
  color: string;
  width: number;
  path: Array<[number, number]>;
};

type MiniStrokeLocal = {
  color: string;
  path: Array<[number, number]>;
  w?: number;
  opacity?: number;
};

const CARTOON_COLLECTIONS_KEY = "yimma_cartoon_collections";

type PieceStoryLink = {
  collectionId: string;
  collectionTitle: string;
};

type PieceProfileSummary = {
  childName: string;
  communicationMode?: string;
  calmingSupport?: string;
  favoriteTopic?: string;
  motivator?: string;
  strength?: string;
};

function toSubjectLabel(s: string | null | undefined): SubjectLabel {
  const v = String(s || "").toLowerCase().trim();
  if (v === "house") return "house";
  if (v === "person" || v === "face") return "person";
  if (v === "flower") return "flower";
  if (v === "tree") return "tree";
  if (v === "cloud") return "cloud";
  if (v === "waves") return "waves";
  if (v === "balloon") return "balloon";
  if (v === "star") return "star";
  if (v === "sun") return "sun";
  if (v === "heart") return "heart";
  if (v === "butterfly") return "butterfly";
  if (v === "rainbow") return "rainbow";
  return "unknown";
}

function denormPath(path: Array<[number, number]>, w: number, h: number) {
  return path.map(([x, y]) => ({ x: x * w, y: y * h }));
}

function pointsToSvgPath(points: Array<{ x: number; y: number }>) {
  if (!points.length) return "";

  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.01} ${p.y + 0.01}`;
  }

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const n = points[i + 1];
    const mx = (p.x + n.x) / 2;
    const my = (p.y + n.y) / 2;
    d += `Q ${p.x} ${p.y} ${mx} ${my}`;
  }

  const last = points[points.length - 1];
  d += ` T ${last.x} ${last.y}`;
  return d;
}

function getRenderableStrokes(piece: StoryPiece | null): PieceStroke[] {
  if (!piece) return [];

  if (Array.isArray(piece.strokes) && piece.strokes.length) {
    return piece.strokes.map((s: any, idx: number) => ({
      id: String(s?.id || `s_${idx}`),
      color: String(s?.color || "#111827"),
      width: Number(s?.width || 8) || 8,
      path: Array.isArray(s?.path) ? s.path : [],
    }));
  }

  const mini = Array.isArray(piece.miniStrokes)
    ? (piece.miniStrokes as MiniStrokeLocal[])
    : [];
  if (!mini.length) return [];

  return mini
    .filter((s) => Array.isArray(s.path) && s.path.length)
    .map((s, idx) => ({
      id: `ms_${idx}`,
      color: s.color || "#111827",
      width: typeof s.w === "number" ? Math.max(2, Math.round(6 + s.w * 6)) : 8,
      path: s.path,
    }));
}

function getMiniStrokes(piece: StoryPiece | null): MiniStroke[] {
  if (!piece) return [];

  if (Array.isArray(piece.miniStrokes) && piece.miniStrokes.length) {
    return piece.miniStrokes.map((s: any) => ({
      color: String(s?.color || "#111827"),
      path: Array.isArray(s?.path) ? s.path : [],
      w: typeof s?.w === "number" ? s.w : undefined,
      opacity: typeof s?.opacity === "number" ? s.opacity : 1,
    }));
  }

  if (Array.isArray(piece.strokes) && piece.strokes.length) {
    return piece.strokes.map((s: any) => ({
      color: String(s?.color || "#111827"),
      path: Array.isArray(s?.path) ? s.path : [],
      w:
        typeof s?.width === "number"
          ? Math.max(0.6, Math.min(2, s.width / 8))
          : 1,
      opacity: 1,
    }));
  }

  return [];
}

function getInputStrokes(piece: StoryPiece | null): InputStroke[] {
  if (!piece) return [];

  if (Array.isArray(piece.strokes) && piece.strokes.length) {
    return piece.strokes.map((s: any, idx: number) => ({
      id: String(s?.id || `s_${idx}`),
      color: String(s?.color || "#111827"),
      width: typeof s?.width === "number" ? s.width : 8,
      path: Array.isArray(s?.path) ? s.path : [],
    }));
  }

  if (Array.isArray(piece.miniStrokes) && piece.miniStrokes.length) {
    return piece.miniStrokes.map((s: any, idx: number) => ({
      id: `ms_${idx}`,
      color: String(s?.color || "#111827"),
      width: 8,
      path: Array.isArray(s?.path) ? s.path : [],
    }));
  }

  return [];
}

function safeDate(ts?: number) {
  try {
    if (!ts) return "";
    return new Date(ts).toLocaleString();
  } catch {
    return "";
  }
}

function labelText(piece: StoryPiece) {
  const locked = piece.subjectLocked === true;
  const label = String(piece.subjectLabel || "unknown");
  if (locked) return `${label} · confirmed`;
  if (label && label !== "unknown") return `${label} · guess`;
  return "unknown";
}

function humanize(value: string) {
  return String(value || "")
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getBestSubject(
  piece: StoryPiece,
  localGuess?: { label: string; confidence: number } | null
) {
  const locked = String(piece.subjectLabel || "").trim().toLowerCase();
  if (locked && locked !== "unknown") return locked;

  const guessed = localGuess?.label ? String(localGuess.label).trim().toLowerCase() : "";
  if (guessed && guessed !== "unknown") return guessed;

  return "";
}

function inferMeaningTags(
  piece: StoryPiece,
  localGuess?: { label: string; confidence: number } | null
) {
  const subject = getBestSubject(piece, localGuess);
  const tags: string[] = [];

  if (subject === "heart") tags.push("feelings");
  if (subject === "person") tags.push("self expression");
  if (subject === "house") tags.push("home");
  if (subject === "sun" || subject === "star" || subject === "rainbow") tags.push("hope");
  if (subject === "cloud" || subject === "waves") tags.push("calm");
  if (subject === "flower" || subject === "tree" || subject === "butterfly") tags.push("nature");

  if (piece.storyAssetType === "scene") tags.push("big idea");
  if (piece.storyAssetType === "symbol") tags.push("small clue");

  return Array.from(new Set(tags));
}

function buildProfileSummary(
  profile: YimmaChildProfile | null | undefined,
  fallbackKidName?: string
): PieceProfileSummary | null {
  if (!profile && !fallbackKidName) return null;

  return {
    childName:
      String(profile?.displayName || fallbackKidName || "Your child").trim() ||
      "Your child",
    communicationMode: profile?.communicationPreferences.primaryModes[0],
    calmingSupport: profile?.regulationProfile.calmingSupports[0],
    favoriteTopic: profile?.motivationProfile.favoriteTopics[0],
    motivator: profile?.motivationProfile.motivators[0],
    strength: profile?.learningProfile.strengths[0],
  };
}

function buildCommunicationRead(
  piece: StoryPiece,
  localGuess?: { label: string; confidence: number } | null,
  profileSummary?: PieceProfileSummary | null
) {
  const subject = getBestSubject(piece, localGuess);
  const childName = profileSummary?.childName || "This child";

  if (subject) {
    if (
      profileSummary?.favoriteTopic &&
      subject.toLowerCase() === profileSummary.favoriteTopic.toLowerCase()
    ) {
      return `${childName} may be returning to a familiar topic through ${humanize(subject)}.`;
    }
    return `This drawing may be ${childName.toLowerCase()} trying to talk about ${humanize(subject)}.`;
  }

  if (profileSummary?.communicationMode) {
    return `This drawing may be ${childName.toLowerCase()} trying to share an idea through ${profileSummary.communicationMode} communication.`;
  }

  return "This drawing may be the child trying to share an idea before using words.";
}

function buildCaregiverBridge(
  piece: StoryPiece,
  localGuess?: { label: string; confidence: number } | null,
  profileSummary?: PieceProfileSummary | null
) {
  const meaningTags = inferMeaningTags(piece, localGuess);
  const subject = getBestSubject(piece, localGuess);

  if (meaningTags.length && subject) {
    let line = `Possible communication clues: ${meaningTags.map(humanize).join(", ")} around ${humanize(subject)}.`;
    if (profileSummary?.calmingSupport) {
      line += ` Try ${profileSummary.calmingSupport} first if the child needs support opening up.`;
    }
    return line;
  }

  if (meaningTags.length) {
    return `Possible communication clues: ${meaningTags.map(humanize).join(", ")}.`;
  }

  if (subject) {
    let line = `Caregiver read: ask gentle follow-up questions about ${humanize(subject)} and what happened next.`;
    if (profileSummary?.strength) {
      line += ` Lean on ${profileSummary.strength} while you ask.`;
    }
    return line;
  }

  if (profileSummary?.motivator) {
    return `Caregiver read: replay the drawing as a story and use ${profileSummary.motivator} as a gentle motivator while asking what the child wants you to notice.`;
  }

  return "Caregiver read: replay the drawing as a story and ask what the child wants you to notice.";
}

function buildStoryRole(
  piece: StoryPiece,
  localGuess?: { label: string; confidence: number } | null,
  profileSummary?: PieceProfileSummary | null
) {
  const label = String(piece.subjectLabel || "").trim();
  const guess = localGuess?.label ? String(localGuess.label).trim() : "";

  if (piece.storyAssetType === "scene") {
    return "This drawing is strong enough to behave like a full story scene anchor.";
  }

  if (piece.storyAssetType === "symbol") {
    return "This drawing works well as a small symbol, clue, or supporting story marker.";
  }

  if (label && label !== "unknown") {
    return `${label} can become a scene character, object, or story clue.`;
  }

  if (guess && guess !== "unknown") {
    return `${guess} can become a scene character, object, or story clue.`;
  }

  if (profileSummary?.favoriteTopic) {
    return `This drawing can become a story clue connected to ${profileSummary.favoriteTopic}.`;
  }

  return "This drawing can become a visual story asset inside a cartoon world.";
}

function buildStoryHook(
  piece: StoryPiece,
  localGuess?: { label: string; confidence: number } | null
) {
  const title = String(piece.title || "This drawing").trim();
  const label = String(piece.subjectLabel || "").trim();
  const guess = localGuess?.label ? String(localGuess.label).trim() : "";

  if (label && label !== "unknown") {
    return `${title} already has a recognizable story identity as ${label}.`;
  }

  if (guess && guess !== "unknown") {
    return `${title} already hints at ${guess}, which makes it a strong candidate for story building.`;
  }

  return `${title} is ready to be selected and turned into a cartoon scene.`;
}

function formatAssetType(value?: "scene" | "object" | "symbol") {
  if (value === "scene") return "Scene";
  if (value === "symbol") return "Symbol";
  return "Object";
}

function formatPalette(palette?: string[]) {
  if (!Array.isArray(palette) || palette.length === 0) return "None";
  return palette.join(" · ");
}

function formatBBox(
  bbox?: { cx: number; cy: number; w: number; h: number }
) {
  if (!bbox) return "Not available";
  return `w ${Math.round(bbox.w * 100)}% · h ${Math.round(
    bbox.h * 100
  )}% · x ${Math.round(bbox.cx * 100)}% · y ${Math.round(bbox.cy * 100)}%`;
}

async function findStoryLinkForPiece(
  pieceId: string
): Promise<PieceStoryLink | null> {
  try {
    const raw = await AsyncStorage.getItem(CARTOON_COLLECTIONS_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    const collections = Array.isArray(parsed) ? parsed : [];

    for (const item of collections) {
      const collectionId = String(item?.id || "").trim();
      if (!collectionId) continue;

      const pieces = Array.isArray(item?.pieces) ? item.pieces : [];
      const pieceIds = Array.isArray(item?.pieceIds) ? item.pieceIds : [];
      const hasPiece =
        pieces.some((piece: any) => String(piece?.id || "").trim() === pieceId) ||
        pieceIds.some((id: any) => String(id || "").trim() === pieceId);

      if (hasPiece) {
        return {
          collectionId,
          collectionTitle:
            String(item?.title || "My Story").trim() || "My Story",
        };
      }
    }
  } catch {}

  return null;
}

export default function PieceDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; kidName?: string }>();

  const pieceId = String(params?.id ?? "").trim();
  const routeKidName = String(params?.kidName ?? "").trim();
  const [kidName, setKidName] = useState(routeKidName || "Michel");

  const [loading, setLoading] = useState(true);
  const [piece, setPiece] = useState<StoryPiece | null>(null);
  const [boxW, setBoxW] = useState(0);
  const [boxH, setBoxH] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [player, setPlayer] = useState<MiniMovie | null>(null);
  const [storyLink, setStoryLink] = useState<PieceStoryLink | null>(null);
  const [childProfile, setChildProfile] = useState<YimmaChildProfile | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [all, linkedStory, profile] = await Promise.all([
        listPieces(kidName),
        findStoryLinkForPiece(pieceId),
        loadSharedChildProfile().catch(() => null),
      ]);
      const found = Array.isArray(all)
        ? all.find((x) => String(x?.id ?? "") === pieceId) ?? null
        : null;
      setPiece(found);
      setStoryLink(linkedStory);
      setChildProfile(profile);
    } catch (e: any) {
      setPiece(null);
      setStoryLink(null);
      Alert.alert("Error", e?.message ?? "Could not load this drawing.");
    } finally {
      setLoading(false);
    }
  }, [kidName, pieceId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useFocusEffect(
    useCallback(() => {
      let alive = true;

      (async () => {
        if (routeKidName) return;
        try {
          const preferredName = await getPreferredChildName();
          if (alive && preferredName) setKidName(preferredName);
        } catch {}
      })();

      return () => {
        alive = false;
      };
    }, [routeKidName])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const renderStrokes = useMemo(() => getRenderableStrokes(piece), [piece]);
  const miniStrokes = useMemo(() => getMiniStrokes(piece), [piece]);
  const inputStrokes = useMemo(() => getInputStrokes(piece), [piece]);

  const localGuess = useMemo(() => {
    if (!miniStrokes.length) return null;
    const g = guessSubject(miniStrokes).guesses[0];
    if (!g) return null;
    return { label: g.label, confidence: g.confidence };
  }, [miniStrokes]);

  const svgPaths = useMemo(() => {
    if (!piece || !boxW || !boxH) return [];

    return renderStrokes
      .filter((s) => Array.isArray(s.path) && s.path.length > 0)
      .map((s) => {
        const pts = denormPath(s.path, boxW, boxH);
        return {
          id: s.id,
          d: pointsToSvgPath(pts),
          color: s.color,
          width: s.width,
        };
      });
  }, [piece, renderStrokes, boxW, boxH]);

  const strokeCount = useMemo(() => {
    if (Array.isArray(piece?.strokes) && piece.strokes.length)
      return piece.strokes.length;
    if (Array.isArray(piece?.miniStrokes) && piece.miniStrokes.length)
      return piece.miniStrokes.length;
    return 0;
  }, [piece]);
  const profileSummary = useMemo(
    () => buildProfileSummary(childProfile, kidName),
    [childProfile, kidName]
  );

  const storyRole = useMemo(() => {
    if (!piece) return "";
    return buildStoryRole(piece, localGuess, profileSummary);
  }, [piece, localGuess, profileSummary]);

  const storyHook = useMemo(() => {
    if (!piece) return "";
    return buildStoryHook(piece, localGuess);
  }, [piece, localGuess]);

  const communicationRead = useMemo(() => {
    if (!piece) return "";
    return buildCommunicationRead(piece, localGuess, profileSummary);
  }, [piece, localGuess, profileSummary]);

  const caregiverBridge = useMemo(() => {
    if (!piece) return "";
    return buildCaregiverBridge(piece, localGuess, profileSummary);
  }, [piece, localGuess, profileSummary]);

  const playMagic = useCallback(() => {
    if (!piece || !inputStrokes.length) return;

    const kid = { name: piece.kidName || kidName, age: 6 };
    const route = routeScene(miniStrokes, kid.name);

    const offlineMode: "calm" | "active" | "creative" =
      route.vibe === "soft"
        ? "calm"
        : route.vibe === "hero"
        ? "active"
        : "creative";

    const subj = piece.subjectLocked
      ? toSubjectLabel(piece.subjectLabel)
      : undefined;

    const offline = runMagicOffline(inputStrokes, {
      mode: offlineMode,
      title: piece.title || "My Drawing",
      subjectLabel: subj,
      serverMode: route.serverMode,
    });

    setPlayer({
      ...offline.movie,
      title: piece.title || "My Drawing",
      autoSpeak: true,
      showStrokes: true,
      showIcon: false,
    });
  }, [inputStrokes, kidName, miniStrokes, piece]);

  const onDelete = useCallback(() => {
    if (!piece) return;

    Alert.alert(
      "Delete drawing?",
      "This will remove this saved drawing from the library.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deletePiece(kidName, piece.id);
              router.replace("/story/library" as any);
            } catch (e: any) {
              Alert.alert(
                "Delete failed",
                e?.message ?? "Could not delete this drawing."
              );
            }
          },
        },
      ]
    );
  }, [kidName, piece, router]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator />
        <Text style={styles.loadingTxt}>Loading…</Text>
      </View>
    );
  }

  if (!piece) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingTxt}>Piece not found.</Text>

        <Pressable
          style={styles.backBtn}
          onPress={() => router.replace("/story/library" as any)}
        >
          <Text style={styles.backTxt}>Back to Library</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>{piece.title || "Drawing"}</Text>
      <Text style={styles.meta}>{labelText(piece)}</Text>

      {!!localGuess ? (
        <Text style={styles.metaSmall}>
          Local guess now: {localGuess.label} (
          {Math.round(localGuess.confidence * 100)}%)
        </Text>
      ) : null}

      <View style={styles.heroCard}>
        <Text style={styles.heroEyebrow}>Communication Drawing</Text>
        <Text style={styles.heroTitle}>This drawing may be helping the child say something important</Text>
        <Text style={styles.heroText}>{storyHook}</Text>

        <View style={styles.heroBadgeRow}>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>{strokeCount} strokes</Text>
          </View>

          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>
              {piece.storyReady ? "Story-ready" : "Growing"}
            </Text>
          </View>

          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>
              {formatAssetType(piece.storyAssetType)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.sectionTitle}>Why this drawing matters</Text>
        <Text style={styles.storyRoleText}>{storyRole}</Text>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Saved</Text>
          <Text style={styles.infoValue}>{safeDate(piece.createdAt)}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Strokes</Text>
          <Text style={styles.infoValue}>{strokeCount}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Kid</Text>
          <Text style={styles.infoValue}>{piece.kidName || kidName}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Story-ready</Text>
          <Text style={styles.infoValue}>
            {piece.storyReady ? "Yes" : "Not yet"}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Asset type</Text>
          <Text style={styles.infoValue}>
            {formatAssetType(piece.storyAssetType)}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Palette</Text>
          <Text style={styles.infoValue}>{formatPalette(piece.palette)}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Visual footprint</Text>
          <Text style={styles.infoValue}>{formatBBox(piece.bbox)}</Text>
        </View>

        <View style={styles.infoRowLast}>
          <Text style={styles.infoLabel}>Signature</Text>
          <Text style={styles.infoValueSmall}>{piece.signature}</Text>
        </View>
      </View>

      <View style={styles.communicationCard}>
        <Text style={styles.sectionTitle}>Communication Read</Text>
        <Text style={styles.communicationText}>{communicationRead}</Text>
        <Text style={styles.communicationSupport}>{caregiverBridge}</Text>
      </View>

      <View
        style={styles.box}
        onLayout={(e) => {
          setBoxW(e.nativeEvent.layout.width);
          setBoxH(e.nativeEvent.layout.height);
        }}
      >
        <Svg width="100%" height="100%">
          {svgPaths.map((p) => (
            <Path
              key={p.id}
              d={p.d}
              stroke={p.color}
              strokeWidth={p.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </Svg>

        {!svgPaths.length ? (
          <View pointerEvents="none" style={styles.emptyOverlay}>
            <Text style={styles.emptyTxt}>No strokes saved in this piece.</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.storyCard}>
        <Text style={styles.sectionTitle}>Story bridge</Text>
        <Text style={styles.storyCardText}>
          {storyLink
            ? `${storyLink.collectionTitle} is already connected to this drawing. You can open Preview, play the story world, or keep using Magic from here.`
            : "Use this drawing inside the Library flow to combine it with other drawings, create a cartoon collection, shape the Story Seed, and move into Preview and Story World."}
        </Text>
      </View>

      {storyLink ? (
        <View style={styles.buttonRow}>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => router.push(`/story/preview?id=${storyLink.collectionId}`)}
          >
            <Text style={styles.primaryBtnTxt}>Open Preview</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryBtn}
            onPress={() => router.push(`/story/${storyLink.collectionId}`)}
          >
            <Text style={styles.secondaryBtnTxt}>Open Story World</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.buttonRow}>
        <Pressable
          style={[styles.primaryBtn, !inputStrokes.length && styles.disabledBtn]}
          onPress={playMagic}
          disabled={!inputStrokes.length}
        >
          <Text
            style={[
              styles.primaryBtnTxt,
              !inputStrokes.length && styles.disabledBtnTxt,
            ]}
          >
            Play Magic
          </Text>
        </Pressable>

        <Pressable
          style={styles.secondaryBtn}
          onPress={() => router.replace("/story/library" as any)}
        >
          <Text style={styles.secondaryBtnTxt}>Back to Library</Text>
        </Pressable>
      </View>

      <View style={styles.buttonRow}>
        <Pressable
          style={styles.secondaryBtnWide}
          onPress={() => router.push("/story/library" as any)}
        >
          <Text style={styles.secondaryBtnTxt}>Select for Story Flow</Text>
        </Pressable>
      </View>

      <Pressable style={styles.deleteBtn} onPress={onDelete}>
        <Text style={styles.deleteBtnTxt}>Delete</Text>
      </Pressable>

      {player ? (
        <AnimPlayer movie={player} onClose={() => setPlayer(null)} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    backgroundColor: "#F9FAFB",
    gap: 12,
  },

  title: {
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
  },

  meta: {
    color: "#6B7280",
    fontWeight: "700",
    marginTop: -4,
  },

  metaSmall: {
    color: "#374151",
    fontWeight: "700",
    fontSize: 12,
    marginTop: -2,
  },

  heroCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    padding: 14,
  },

  heroEyebrow: {
    fontSize: 12,
    fontWeight: "900",
    color: "#4F46E5",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  heroTitle: {
    marginTop: 8,
    fontSize: 20,
    fontWeight: "900",
    color: "#111827",
    lineHeight: 26,
  },

  heroText: {
    marginTop: 10,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 20,
  },

  heroBadgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },

  heroBadge: {
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },

  heroBadgeText: {
    color: "#4338CA",
    fontWeight: "900",
    fontSize: 12,
  },

  infoCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    padding: 14,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 10,
  },

  storyRoleText: {
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 20,
    marginBottom: 12,
  },

  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingBottom: 10,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },

  infoRowLast: {
    gap: 8,
  },

  infoLabel: {
    color: "#6B7280",
    fontWeight: "800",
    fontSize: 12,
  },

  infoValue: {
    flex: 1,
    textAlign: "right",
    color: "#111827",
    fontWeight: "900",
    fontSize: 13,
  },

  infoValueSmall: {
    marginTop: 6,
    color: "#374151",
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 18,
  },

  box: {
    height: 320,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },

  emptyOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyTxt: {
    color: "#9CA3AF",
    fontWeight: "900",
  },

  storyCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    padding: 14,
  },

  communicationCard: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    borderRadius: 16,
    padding: 14,
  },

  communicationText: {
    color: "#1F2937",
    fontWeight: "800",
    lineHeight: 21,
  },

  communicationSupport: {
    marginTop: 8,
    color: "#475569",
    fontWeight: "700",
    lineHeight: 20,
  },

  storyCardText: {
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 20,
  },

  buttonRow: {
    flexDirection: "row",
    gap: 10,
  },

  primaryBtn: {
    flex: 1,
    backgroundColor: "#2563EB",
    borderWidth: 1,
    borderColor: "#2563EB",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
  },

  primaryBtnTxt: {
    color: "#FFFFFF",
    fontWeight: "900",
  },

  secondaryBtn: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
  },

  secondaryBtnWide: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
  },

  secondaryBtnTxt: {
    color: "#111827",
    fontWeight: "900",
  },

  deleteBtn: {
    backgroundColor: "#111827",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
  },

  deleteBtnTxt: {
    color: "#FFFFFF",
    fontWeight: "900",
  },

  disabledBtn: {
    backgroundColor: "#E5E7EB",
    borderColor: "#E5E7EB",
  },

  disabledBtnTxt: {
    color: "#9CA3AF",
  },

  backBtn: {
    marginTop: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.06)",
  },

  backTxt: {
    fontWeight: "900",
    color: "#111827",
  },

  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#F9FAFB",
  },

  loadingTxt: {
    marginTop: 10,
    color: "#6B7280",
    fontWeight: "700",
  },
});
