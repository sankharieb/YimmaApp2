// app/story/index.tsx
// ✅ FULL FILE
// ✅ Stronger Yimma story front door
// ✅ Keeps existing story home structure
// ✅ Keeps recent flow loading intact
// ✅ NEW: adaptive recommendation hero
// ✅ NEW: learned preference summary
// ✅ NEW: better recent-story recommendation
// ✅ NEW: less prototype feel on story entry
// ✅ NO architecture break

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  getAdaptiveStoryHint,
  type AdaptiveStoryHint,
} from "../../ai/recommender";

type RecentCartoonCollection = {
  id: string;
  title: string;
  subtitle?: string;
  createdAt?: number | string;
  pieces?: any[];
  pieceIds?: string[];
  storySeedPlan?: {
    mood?: string;
    theme?: string;
    goal?: string;
    title?: string;
    intro?: string;
    openingLine?: string;
  };
  raw?: any;
};

const COLLECTION_KEYS = [
  "yimma_cartoon_collections",
  "yimma_story_cartoon_collections",
  "yimma_story_collections",
  "story_cartoon_collections",
  "cartoon_collections",
];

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

function normalizeCollection(raw: any): RecentCartoonCollection | null {
  if (!raw || typeof raw !== "object") return null;

  const id = safeId(raw?.id, "");
  if (!id) return null;

  const pieces = Array.isArray(raw?.pieces)
    ? raw.pieces
    : Array.isArray(raw?.items)
    ? raw.items
    : Array.isArray(raw?.drawings)
    ? raw.drawings
    : [];

  const pieceIds = Array.isArray(raw?.pieceIds)
    ? raw.pieceIds
    : pieces.map((piece: any) => safeId(piece?.id, "")).filter(Boolean);

  return {
    id,
    title:
      safeString(raw?.title) ||
      safeString(raw?.name) ||
      safeString(raw?.label) ||
      "My Cartoon",
    subtitle:
      safeString(raw?.subtitle) ||
      safeString(raw?.description) ||
      safeString(raw?.storySeed) ||
      undefined,
    createdAt: raw?.createdAt ?? raw?.updatedAt ?? raw?.timestamp,
    pieces,
    pieceIds,
    storySeedPlan:
      raw?.storySeedPlan && typeof raw.storySeedPlan === "object"
        ? raw.storySeedPlan
        : undefined,
    raw,
  };
}

async function loadRecentCollections(): Promise<RecentCartoonCollection[]> {
  let allCollections: RecentCartoonCollection[] = [];

  for (const key of COLLECTION_KEYS) {
    try {
      const rawValue = await AsyncStorage.getItem(key);
      if (!rawValue) continue;

      const parsed = JSON.parse(rawValue);
      const list = Array.isArray(parsed) ? parsed : [];
      const cleaned = list
        .map(normalizeCollection)
        .filter(Boolean) as RecentCartoonCollection[];

      if (cleaned.length > 0) {
        allCollections = allCollections.concat(cleaned);
      }
    } catch {
      // continue
    }
  }

  const byId = new Map<string, RecentCartoonCollection>();
  for (const collection of allCollections) {
    const existing = byId.get(collection.id);
    const currentTime = Number(collection.createdAt || 0);
    const existingTime = Number(existing?.createdAt || 0);

    if (!existing || currentTime >= existingTime) {
      byId.set(collection.id, collection);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const aTime = Number(a.createdAt || 0);
    const bTime = Number(b.createdAt || 0);
    return bTime - aTime;
  });
}

function formatDate(value?: number | string) {
  if (value === undefined || value === null) return "";

  const date =
    typeof value === "number" ? new Date(value) : new Date(String(value));

  if (Number.isNaN(date.getTime())) return "";

  try {
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

function joinPretty(values: string[]) {
  const clean = values.filter(Boolean);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")}, and ${clean[clean.length - 1]}`;
}

function humanize(value: string) {
  return safeString(value)
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getRecentCollectionSummary(collection: RecentCartoonCollection) {
  const intro = safeString(collection.storySeedPlan?.intro);
  if (intro) return intro;

  const openingLine = safeString(collection.storySeedPlan?.openingLine);
  if (openingLine) return openingLine;

  const subtitle = safeString(collection.subtitle);
  if (subtitle) return subtitle;

  return "A saved story flow ready to continue.";
}

function getCollectionSceneCount(collection: RecentCartoonCollection) {
  if (Array.isArray(collection.pieces) && collection.pieces.length > 0) {
    return collection.pieces.length;
  }

  if (Array.isArray(collection.pieceIds) && collection.pieceIds.length > 0) {
    return collection.pieceIds.length;
  }

  return 0;
}

function getCollectionMoodChip(collection: RecentCartoonCollection) {
  const mood = safeString(collection.storySeedPlan?.mood).toLowerCase();
  const theme = safeString(collection.storySeedPlan?.theme).toLowerCase();

  if (mood === "sleepy") return "Sleepy";
  if (mood === "happy") return "Happy";
  if (mood === "brave") return "Brave";
  if (mood === "curious") return "Curious";
  if (theme === "bedtime") return "Bedtime";
  if (theme === "school") return "School";
  if (theme === "friendship") return "Friendship";
  if (theme === "feelings") return "Feelings";
  return "Story";
}

function getCollectionGoal(collection: RecentCartoonCollection) {
  return safeString(collection.storySeedPlan?.goal);
}

function getRecommendedCollection(
  collections: RecentCartoonCollection[],
  adaptiveHint: AdaptiveStoryHint | null
): RecentCartoonCollection | null {
  if (collections.length === 0) return null;
  if (!adaptiveHint) return collections[0] ?? null;

  const preferredGoals = new Set(
    (adaptiveHint.preferredGoals || []).map((item) => safeString(item).toLowerCase())
  );
  const preferredMoods = new Set(
    (adaptiveHint.preferredMoods || []).map((item) => safeString(item).toLowerCase())
  );
  const likedSubjects = new Set(
    (adaptiveHint.likedSubjects || []).map((item) => safeString(item).toLowerCase())
  );
  const avoidedSubjects = new Set(
    (adaptiveHint.avoidedSubjects || []).map((item) => safeString(item).toLowerCase())
  );

  let best: RecentCartoonCollection | null = null;
  let bestScore = -Infinity;

  for (const collection of collections) {
    const goal = safeString(collection.storySeedPlan?.goal).toLowerCase();
    const mood = safeString(collection.storySeedPlan?.mood).toLowerCase();
    const subjectPool = [
      ...(Array.isArray(collection.pieces)
        ? collection.pieces.map((piece: any) =>
            safeString(
              piece?.raw?.subjectLabel ||
                piece?.raw?.subjectGuess ||
                piece?.raw?.sceneSubject ||
                piece?.title
            ).toLowerCase()
          )
        : []),
    ].filter(Boolean);

    let score = 0;

    if (
      adaptiveHint.suggestedSkillName &&
      goal === safeString(adaptiveHint.suggestedSkillName).toLowerCase()
    ) {
      score += 10;
    }

    if (goal && preferredGoals.has(goal)) score += 7;
    if (mood && preferredMoods.has(mood)) score += 4;

    for (const subject of subjectPool) {
      if (likedSubjects.has(subject)) score += 5;
      if (avoidedSubjects.has(subject)) score -= 6;
    }

    score += Math.min(getCollectionSceneCount(collection), 5);
    score += Number(collection.createdAt || 0) / 1_000_000_000_000;

    if (score > bestScore) {
      bestScore = score;
      best = collection;
    }
  }

  return best ?? collections[0] ?? null;
}

function getAdaptiveHeroTitle(adaptiveHint: AdaptiveStoryHint | null) {
  if (!adaptiveHint) return "Yimma Story World";

  if (adaptiveHint.suggestedSkillName) {
    return `Recommended Next Story: ${adaptiveHint.suggestedSkillName}`;
  }

  if (adaptiveHint.likedSubjects.length) {
    return `More Stories About ${joinPretty(
      adaptiveHint.likedSubjects.map(humanize)
    )}`;
  }

  return "Yimma Story World";
}

function getAdaptiveHeroText(adaptiveHint: AdaptiveStoryHint | null) {
  if (!adaptiveHint) {
    return "Start with saved drawings, combine them into a cartoon collection, shape the story feeling, preview the flow, and then open the story world scene by scene.";
  }

  return adaptiveHint.nextHint;
}

export default function StoryHomeScreen() {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [recentCollections, setRecentCollections] = useState<
    RecentCartoonCollection[]
  >([]);
  const [adaptiveHint, setAdaptiveHint] = useState<AdaptiveStoryHint | null>(null);

  const loadHome = useCallback(async () => {
    try {
      setLoading(true);
      const [collections, nextHint] = await Promise.all([
        loadRecentCollections(),
        getAdaptiveStoryHint().catch(() => null),
      ]);
      setRecentCollections(collections.slice(0, 4));
      setAdaptiveHint(nextHint);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadHome();
    }, [loadHome])
  );

  const recentCount = recentCollections.length;

  const recentSummary = useMemo(() => {
    if (recentCount === 0) {
      return "No saved cartoon story flows yet.";
    }

    if (recentCount === 1) {
      return "1 recent story flow ready to continue.";
    }

    return `${recentCount} recent story flows ready to continue.`;
  }, [recentCount]);

  const recommendedCollection = useMemo(
    () => getRecommendedCollection(recentCollections, adaptiveHint),
    [recentCollections, adaptiveHint]
  );

  const preferredSubjectsText = useMemo(() => {
    if (!adaptiveHint?.likedSubjects?.length) return "";
    return joinPretty(adaptiveHint.likedSubjects.map(humanize));
  }, [adaptiveHint]);

  const preferredGoalsText = useMemo(() => {
    if (!adaptiveHint?.preferredGoals?.length) return "";
    return joinPretty(adaptiveHint.preferredGoals.map(humanize));
  }, [adaptiveHint]);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadHome} />}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>Stories</Text>
      <Text style={styles.sub}>
        Turn drawings into cartoons, shape the story seed, preview the idea,
        and open the story world.
      </Text>

      <View style={styles.heroCard}>
        <Text style={styles.heroEyebrow}>Yimma Story World</Text>
        <Text style={styles.heroTitle}>{getAdaptiveHeroTitle(adaptiveHint)}</Text>
        <Text style={styles.heroText}>{getAdaptiveHeroText(adaptiveHint)}</Text>

        <View style={styles.heroPills}>
          <View style={styles.heroPill}>
            <Text style={styles.heroPillText}>Library</Text>
          </View>
          <View style={styles.heroPill}>
            <Text style={styles.heroPillText}>Seed</Text>
          </View>
          <View style={styles.heroPill}>
            <Text style={styles.heroPillText}>Preview</Text>
          </View>
          <View style={styles.heroPill}>
            <Text style={styles.heroPillText}>Story World</Text>
          </View>
        </View>

        {preferredSubjectsText ? (
          <View style={styles.learnedInfoCard}>
            <Text style={styles.learnedInfoLabel}>Liked subjects</Text>
            <Text style={styles.learnedInfoText}>{preferredSubjectsText}</Text>
          </View>
        ) : null}

        {preferredGoalsText ? (
          <View style={styles.learnedInfoCard}>
            <Text style={styles.learnedInfoLabel}>Preferred goals</Text>
            <Text style={styles.learnedInfoText}>{preferredGoalsText}</Text>
          </View>
        ) : null}

        <Pressable
          style={styles.primaryBtn}
          onPress={() => router.push("/story/library" as any)}
        >
          <Text style={styles.primaryBtnText}>Start in Story Library</Text>
        </Pressable>
      </View>

      {recommendedCollection ? (
        <View style={styles.recommendedCard}>
          <Text style={styles.recommendedEyebrow}>Recommended next story</Text>
          <Text style={styles.recommendedTitle}>{recommendedCollection.title}</Text>
          <Text style={styles.recommendedText}>
            {getRecentCollectionSummary(recommendedCollection)}
          </Text>

          <View style={styles.recommendedMetaRow}>
            <Text style={styles.recommendedMetaChip}>
              {getCollectionSceneCount(recommendedCollection)} scene
              {getCollectionSceneCount(recommendedCollection) === 1 ? "" : "s"}
            </Text>

            <Text style={styles.recommendedMetaChip}>
              {getCollectionMoodChip(recommendedCollection)}
            </Text>

            {!!getCollectionGoal(recommendedCollection) && (
              <Text style={styles.recommendedMetaChip}>
                Goal: {getCollectionGoal(recommendedCollection)}
              </Text>
            )}
          </View>

          <View style={styles.storyActions}>
            <Pressable
              style={styles.playButton}
              onPress={() =>
                router.push({
                  pathname: "/story/library/cartoon/[id]",
                  params: { id: recommendedCollection.id },
                } as any)
              }
            >
              <Text style={styles.playButtonText}>Play Recommended</Text>
            </Pressable>

            <Pressable
              style={styles.readButton}
              onPress={() =>
                router.push({
                  pathname: "/story/seed",
                  params: { id: recommendedCollection.id },
                } as any)
              }
            >
              <Text style={styles.readButtonText}>Adjust Story</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={styles.quickGrid}>
        <Pressable
          style={styles.quickCard}
          onPress={() => router.push("/story/library" as any)}
        >
          <Text style={styles.cardIcon}>🎨</Text>
          <Text style={styles.cardTitle}>Open Library</Text>
          <Text style={styles.cardText}>
            Select saved drawings and create a cartoon collection.
          </Text>
        </Pressable>

        <Pressable
          style={styles.quickCard}
          onPress={() => router.push("/drawing" as any)}
        >
          <Text style={styles.cardIcon}>🖍️</Text>
          <Text style={styles.cardTitle}>Draw First</Text>
          <Text style={styles.cardText}>
            Go to Draw &amp; Magic and save more drawings for story building.
          </Text>
        </Pressable>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>How the story flow works</Text>

        <View style={styles.stepRow}>
          <View style={styles.stepDot}>
            <Text style={styles.stepDotText}>1</Text>
          </View>
          <View style={styles.stepBody}>
            <Text style={styles.stepTitle}>Library</Text>
            <Text style={styles.stepText}>
              Select one or more saved drawings and create a cartoon collection.
            </Text>
          </View>
        </View>

        <View style={styles.stepRow}>
          <View style={styles.stepDot}>
            <Text style={styles.stepDotText}>2</Text>
          </View>
          <View style={styles.stepBody}>
            <Text style={styles.stepTitle}>Story Seed</Text>
            <Text style={styles.stepText}>
              Pick the goal and let Yimma shape the story direction more intelligently.
            </Text>
          </View>
        </View>

        <View style={styles.stepRow}>
          <View style={styles.stepDot}>
            <Text style={styles.stepDotText}>3</Text>
          </View>
          <View style={styles.stepBody}>
            <Text style={styles.stepTitle}>Preview</Text>
            <Text style={styles.stepText}>
              Review the opening setup and make sure the story direction feels right.
            </Text>
          </View>
        </View>

        <View style={styles.stepRow}>
          <View style={styles.stepDot}>
            <Text style={styles.stepDotText}>4</Text>
          </View>
          <View style={styles.stepBody}>
            <Text style={styles.stepTitle}>Story World</Text>
            <Text style={styles.stepText}>
              Open the story and move through the scenes with a stronger story identity.
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.recentCard}>
        <View style={styles.recentHead}>
          <View style={styles.recentHeadText}>
            <Text style={styles.recentTitle}>Recent story flows</Text>
            <Text style={styles.recentSub}>{recentSummary}</Text>
          </View>

          <Pressable style={styles.refreshBtn} onPress={loadHome}>
            <Text style={styles.refreshTxt}>{loading ? "…" : "Refresh"}</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator />
            <Text style={styles.loadingText}>Loading recent stories…</Text>
          </View>
        ) : recentCollections.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Nothing recent yet</Text>
            <Text style={styles.emptyText}>
              Create your first cartoon collection from the library to start the
              full story flow.
            </Text>

            <Pressable
              style={styles.secondaryWideBtn}
              onPress={() => router.push("/story/library" as any)}
            >
              <Text style={styles.secondaryWideBtnText}>Open Library</Text>
            </Pressable>
          </View>
        ) : (
          recentCollections.map((collection) => {
            const sceneCount = getCollectionSceneCount(collection);
            const isRecommended = recommendedCollection?.id === collection.id;
            const collectionGoal = getCollectionGoal(collection);

            return (
              <View
                key={collection.id}
                style={[
                  styles.recentRowCard,
                  isRecommended && styles.recentRowCardRecommended,
                ]}
              >
                <Pressable
                  style={styles.recentRowTop}
                  onPress={() =>
                    router.push({
                      pathname: "/story/seed",
                      params: { id: collection.id },
                    } as any)
                  }
                >
                  <View
                    style={[
                      styles.recentThumb,
                      isRecommended && styles.recentThumbRecommended,
                    ]}
                  >
                    <Text style={styles.recentThumbText}>
                      {isRecommended ? "⭐" : "✨"}
                    </Text>
                  </View>

                  <View style={styles.recentBody}>
                    <Text style={styles.recentRowTitle} numberOfLines={1}>
                      {collection.title}
                    </Text>

                    <Text style={styles.recentRowSubtitle} numberOfLines={2}>
                      {getRecentCollectionSummary(collection)}
                    </Text>

                    <View style={styles.badgeRow}>
                      <Text style={styles.badge}>
                        {sceneCount} scene{sceneCount === 1 ? "" : "s"}
                      </Text>

                      <Text style={styles.badge}>{getCollectionMoodChip(collection)}</Text>

                      {!!collectionGoal && <Text style={styles.badge}>{collectionGoal}</Text>}

                      {!!formatDate(collection.createdAt) && (
                        <Text style={styles.badge}>
                          {formatDate(collection.createdAt)}
                        </Text>
                      )}
                    </View>
                  </View>

                  <Text style={styles.chev}>›</Text>
                </Pressable>

                <View style={styles.flowActions}>
                  <Pressable
                    style={[styles.flowBtn, styles.flowBtnPrimary]}
                    onPress={() =>
                      router.push({
                        pathname: "/story/seed",
                        params: { id: collection.id },
                      } as any)
                    }
                  >
                    <Text style={[styles.flowBtnText, styles.flowBtnTextPrimary]}>
                      Seed
                    </Text>
                  </Pressable>

                  <Pressable
                    style={styles.flowBtn}
                    onPress={() =>
                      router.push({
                        pathname: "/story/preview",
                        params: { id: collection.id },
                      } as any)
                    }
                  >
                    <Text style={styles.flowBtnText}>Preview</Text>
                  </Pressable>

                  <Pressable
                    style={styles.flowBtn}
                    onPress={() =>
                      router.push({
                        pathname: "/story/[id]",
                        params: { id: collection.id },
                      } as any)
                    }
                  >
                    <Text style={styles.flowBtnText}>Story</Text>
                  </Pressable>

                  <Pressable
                    style={styles.flowBtn}
                    onPress={() =>
                      router.push({
                        pathname: "/story/library/cartoon/[id]",
                        params: { id: collection.id },
                      } as any)
                    }
                  >
                    <Text style={styles.flowBtnText}>Player</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>

      <View style={styles.bottomRow}>
        <Pressable
          style={styles.secondaryBtn}
          onPress={() => router.push("/drawing" as any)}
        >
          <Text style={styles.secondaryBtnText}>Go to Draw &amp; Magic</Text>
        </Pressable>

        <Pressable
          style={styles.secondaryBtn}
          onPress={() => router.push("/story/library" as any)}
        >
          <Text style={styles.secondaryBtnText}>Open Story Library</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    backgroundColor: "#F9FAFB",
    gap: 14,
  },

  title: {
    fontSize: 28,
    fontWeight: "900",
    color: "#111827",
  },

  sub: {
    marginTop: 2,
    color: "#6B7280",
    fontWeight: "700",
    lineHeight: 20,
  },

  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  heroEyebrow: {
    fontSize: 12,
    fontWeight: "900",
    color: "#4F46E5",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },

  heroTitle: {
    marginTop: 8,
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
    lineHeight: 30,
  },

  heroText: {
    marginTop: 10,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 20,
  },

  heroPills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },

  heroPill: {
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },

  heroPillText: {
    color: "#4338CA",
    fontWeight: "900",
    fontSize: 12,
  },

  learnedInfoCard: {
    marginTop: 12,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    padding: 12,
  },

  learnedInfoLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: "#6B7280",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },

  learnedInfoText: {
    color: "#111827",
    fontWeight: "800",
    lineHeight: 19,
  },

  primaryBtn: {
    marginTop: 16,
    backgroundColor: "#111827",
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: "center",
  },

  primaryBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },

  recommendedCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#C7D2FE",
  },

  recommendedEyebrow: {
    fontSize: 12,
    fontWeight: "900",
    color: "#4338CA",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },

  recommendedTitle: {
    marginTop: 8,
    fontSize: 20,
    fontWeight: "900",
    color: "#111827",
  },

  recommendedText: {
    marginTop: 8,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 20,
  },

  recommendedMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },

  recommendedMetaChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#EEF2FF",
    color: "#4338CA",
    fontSize: 12,
    fontWeight: "900",
  },

  quickGrid: {
    gap: 12,
  },

  quickCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  cardIcon: {
    fontSize: 28,
  },

  cardTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
  },

  cardText: {
    marginTop: 8,
    color: "#6B7280",
    fontWeight: "700",
    lineHeight: 19,
  },

  infoCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 14,
  },

  infoTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
  },

  stepRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
  },

  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },

  stepDotText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 12,
  },

  stepBody: {
    flex: 1,
  },

  stepTitle: {
    fontWeight: "900",
    color: "#111827",
    fontSize: 14,
  },

  stepText: {
    marginTop: 4,
    color: "#6B7280",
    fontWeight: "700",
    lineHeight: 18,
  },

  recentCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  recentHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },

  recentHeadText: {
    flex: 1,
    paddingRight: 10,
  },

  recentTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
  },

  recentSub: {
    marginTop: 6,
    color: "#6B7280",
    fontWeight: "700",
    lineHeight: 18,
  },

  refreshBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
  },

  refreshTxt: {
    fontWeight: "900",
    color: "#111827",
  },

  loadingWrap: {
    paddingVertical: 24,
    alignItems: "center",
    justifyContent: "center",
  },

  loadingText: {
    marginTop: 10,
    color: "#6B7280",
    fontWeight: "700",
  },

  emptyBox: {
    paddingTop: 18,
    paddingBottom: 4,
    alignItems: "center",
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
  },

  emptyText: {
    marginTop: 8,
    color: "#6B7280",
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 19,
  },

  secondaryWideBtn: {
    marginTop: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },

  secondaryWideBtnText: {
    color: "#111827",
    fontWeight: "900",
  },

  recentRowCard: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },

  recentRowCardRecommended: {
    borderTopColor: "#C7D2FE",
  },

  recentRowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  recentThumb: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    alignItems: "center",
    justifyContent: "center",
  },

  recentThumbRecommended: {
    backgroundColor: "#E0E7FF",
    borderColor: "#A5B4FC",
  },

  recentThumbText: {
    fontSize: 22,
  },

  recentBody: {
    flex: 1,
  },

  recentRowTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: "#111827",
  },

  recentRowSubtitle: {
    marginTop: 4,
    color: "#6B7280",
    fontWeight: "700",
    lineHeight: 18,
  },

  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },

  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    fontSize: 12,
    fontWeight: "800",
    color: "#374151",
  },

  chev: {
    fontSize: 24,
    fontWeight: "900",
    color: "#9CA3AF",
  },

  flowActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },

  flowBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  flowBtnPrimary: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },

  flowBtnText: {
    color: "#111827",
    fontWeight: "900",
    fontSize: 12,
  },

  flowBtnTextPrimary: {
    color: "#FFFFFF",
  },

  storyActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },

  playButton: {
    flex: 1,
    backgroundColor: "#111827",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  playButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },

  readButton: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  readButtonText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "800",
  },

  bottomRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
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

  secondaryBtnText: {
    color: "#111827",
    fontWeight: "900",
    textAlign: "center",
  },
});