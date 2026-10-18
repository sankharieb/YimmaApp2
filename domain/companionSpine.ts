import AsyncStorage from "@react-native-async-storage/async-storage";

const COMPANION_MEMORY_KEY = "yimma.companionMemory.v1";

export type CompanionMemoryEntry = {
  tag: string;
  count: number;
  lastAt: number;
};

export type CompanionMemorySnapshot = {
  childId: string;
  confusingSituations: CompanionMemoryEntry[];
  helpfulSupports: CompanionMemoryEntry[];
  selfAdvocacyMethods: CompanionMemoryEntry[];
  updatedAt: number;
};

type StoredCompanionMemory = Record<string, CompanionMemorySnapshot>;

function toSortedEntries(map: Map<string, CompanionMemoryEntry>) {
  return Array.from(map.values()).sort((a, b) => b.count - a.count || b.lastAt - a.lastAt);
}

function bumpEntry(entries: CompanionMemoryEntry[], tag?: string) {
  const cleanTag = String(tag || "").trim();
  if (!cleanTag) return entries;
  const next = new Map(entries.map((entry) => [entry.tag, entry]));
  const current = next.get(cleanTag);
  next.set(cleanTag, {
    tag: cleanTag,
    count: (current?.count ?? 0) + 1,
    lastAt: Date.now(),
  });
  return toSortedEntries(next);
}

function buildEmptySnapshot(childId: string): CompanionMemorySnapshot {
  return {
    childId,
    confusingSituations: [],
    helpfulSupports: [],
    selfAdvocacyMethods: [],
    updatedAt: Date.now(),
  };
}

async function loadStore(): Promise<StoredCompanionMemory> {
  const raw = await AsyncStorage.getItem(COMPANION_MEMORY_KEY).catch(() => null);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function saveStore(store: StoredCompanionMemory) {
  await AsyncStorage.setItem(COMPANION_MEMORY_KEY, JSON.stringify(store)).catch(() => {});
}

export async function loadCompanionMemory(childId: string): Promise<CompanionMemorySnapshot> {
  const store = await loadStore();
  const existing = store[childId];
  if (!existing) return buildEmptySnapshot(childId);
  return {
    childId,
    confusingSituations: Array.isArray(existing.confusingSituations) ? existing.confusingSituations : [],
    helpfulSupports: Array.isArray(existing.helpfulSupports) ? existing.helpfulSupports : [],
    selfAdvocacyMethods: Array.isArray(existing.selfAdvocacyMethods) ? existing.selfAdvocacyMethods : [],
    updatedAt: typeof existing.updatedAt === "number" ? existing.updatedAt : Date.now(),
  };
}

export async function recordCompanionSignals(
  childId: string,
  signals: {
    confusingSituation?: string;
    helpfulSupport?: string;
    selfAdvocacyMethod?: string;
  }
): Promise<CompanionMemorySnapshot> {
  const store = await loadStore();
  const current = store[childId] ?? buildEmptySnapshot(childId);
  const next: CompanionMemorySnapshot = {
    childId,
    confusingSituations: bumpEntry(current.confusingSituations, signals.confusingSituation),
    helpfulSupports: bumpEntry(current.helpfulSupports, signals.helpfulSupport),
    selfAdvocacyMethods: bumpEntry(current.selfAdvocacyMethods, signals.selfAdvocacyMethod),
    updatedAt: Date.now(),
  };
  store[childId] = next;
  await saveStore(store);
  return next;
}

export function topCompanionEntry(entries: CompanionMemoryEntry[]) {
  return Array.isArray(entries) && entries.length ? entries[0] : null;
}
