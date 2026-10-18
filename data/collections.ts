// data/collections.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

function normKid(kidName: string) {
  return (kidName || "kid").trim().toLowerCase().slice(0, 24);
}

export function collectionsKey(kidName: string) {
  return `yimma:draw:collections:${normKid(kidName)}`;
}

export type DrawingCollection = {
  id: string;
  kidName: string;

  title: string;
  createdAt: number;
  updatedAt: number;

  // “selected set” always lives in pieceIds.
  // orderMode controls how we interpret them for playback.
  orderMode: "auto" | "manual";
  sortDir?: "asc" | "desc"; // auto mode: by piece.createdAt
  pieceIds: string[];

  source?: "cartoon";
};

function normalizeCollection(raw: any): DrawingCollection | null {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim();
  if (!id) return null;

  const kidName = String(raw.kidName || "kid");
  const createdAt = Number(raw.createdAt || 0) || Date.now();
  const updatedAt = Number(raw.updatedAt || createdAt) || createdAt;
  const title = String(raw.title || "My Cartoon");
  const orderMode = raw.orderMode === "manual" ? "manual" : "auto";
  const sortDir = raw.sortDir === "asc" ? "asc" : "desc";
  const pieceIds = Array.isArray(raw.pieceIds) ? raw.pieceIds.map((x: any) => String(x)).filter(Boolean) : [];

  return {
    id,
    kidName,
    title,
    createdAt,
    updatedAt,
    orderMode,
    sortDir,
    pieceIds,
    source: raw.source === "cartoon" ? "cartoon" : undefined,
  };
}

export async function listCollections(kidName: string): Promise<DrawingCollection[]> {
  try {
    const raw = await AsyncStorage.getItem(collectionsKey(kidName));
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr.map(normalizeCollection).filter(Boolean) as DrawingCollection[];
  } catch {
    return [];
  }
}

export async function getCollection(kidName: string, id: string): Promise<DrawingCollection | null> {
  const all = await listCollections(kidName);
  return all.find((c) => c.id === id) || null;
}

export async function saveCollection(kidName: string, col: DrawingCollection): Promise<void> {
  const all = await listCollections(kidName);
  const next = [col, ...all.filter((c) => c.id !== col.id)];
  await AsyncStorage.setItem(collectionsKey(kidName), JSON.stringify(next));
}

export async function createCollection(args: {
  kidName: string;
  title?: string;
  pieceIds: string[];
  orderMode?: "auto" | "manual";
  sortDir?: "asc" | "desc";
}): Promise<DrawingCollection> {
  const now = Date.now();
  const col: DrawingCollection = {
    id: `c_${now}_${Math.random().toString(16).slice(2)}`,
    kidName: args.kidName,
    title: args.title ? String(args.title) : "My Cartoon",
    createdAt: now,
    updatedAt: now,
    orderMode: args.orderMode || "auto",
    sortDir: args.sortDir || "asc",
    pieceIds: Array.isArray(args.pieceIds) ? args.pieceIds : [],
    source: "cartoon",
  };
  await saveCollection(args.kidName, col);
  return col;
}

export async function deleteCollection(kidName: string, id: string): Promise<void> {
  const all = await listCollections(kidName);
  const next = all.filter((c) => c.id !== id);
  await AsyncStorage.setItem(collectionsKey(kidName), JSON.stringify(next));
}

export async function clearCollections(kidName: string): Promise<void> {
  await AsyncStorage.removeItem(collectionsKey(kidName));
}
