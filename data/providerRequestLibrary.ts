import AsyncStorage from "@react-native-async-storage/async-storage";

import type {
  ProviderName,
  ProviderRequest,
  ProviderRequestBundle,
  ProviderRequestType,
} from "../types/provider-adapter";

export const PROVIDER_REQUEST_LIBRARY_KEY = "yimma.providerRequestLibrary.v1";

type ProviderRequestLibraryStore = {
  version: number;
  requestBundles: ProviderRequestBundle[];
};

function sanitizeString(value: unknown) {
  return String(value ?? "").trim();
}

function sanitizeStringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => sanitizeString(item)).filter(Boolean);
}

function sanitizeProvider(value: unknown): ProviderName {
  if (value === "runway" || value === "openai") return value;
  return "leonardo";
}

function sanitizeRequestType(value: unknown): ProviderRequestType {
  if (value === "animation" || value === "video" || value === "narration") return value;
  return "image";
}

function sanitizeProviderSettings(
  raw: unknown
): Record<string, string | number | boolean | string[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const entries = Object.entries(raw as Record<string, unknown>);
  const next: Record<string, string | number | boolean | string[]> = {};

  entries.forEach(([key, value]) => {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      next[key] = value;
      return;
    }

    if (Array.isArray(value)) {
      next[key] = value.map((item) => sanitizeString(item)).filter(Boolean);
    }
  });

  return next;
}

function sanitizeRequest(raw: any, index: number): ProviderRequest | null {
  if (!raw || typeof raw !== "object") return null;

  const id = sanitizeString(raw.id) || `provider_request_${index + 1}`;
  const promptBundleId = sanitizeString(raw.promptBundleId);
  const promptId = sanitizeString(raw.promptId);
  const translatedPrompt = sanitizeString(raw.translatedPrompt);

  if (!id || !promptBundleId || !promptId || !translatedPrompt) {
    return null;
  }

  return {
    id,
    provider: sanitizeProvider(raw.provider),
    promptBundleId,
    promptId,
    requestType: sanitizeRequestType(raw.requestType),
    translatedPrompt,
    providerSettings: sanitizeProviderSettings(raw.providerSettings),
    qualityGuards: sanitizeStringList(raw.qualityGuards),
  };
}

function sanitizeRequestBundle(raw: any): ProviderRequestBundle | null {
  if (!raw || typeof raw !== "object") return null;

  const id = sanitizeString(raw.id);
  const provider = sanitizeProvider(raw.provider);
  const promptBundleId = sanitizeString(raw.promptBundleId);
  const missionId = sanitizeString(raw.missionId);
  const storyboardId = sanitizeString(raw.storyboardId);
  const sceneScriptId = sanitizeString(raw.sceneScriptId);
  const mediaBlueprintId = sanitizeString(raw.mediaBlueprintId);
  const title = sanitizeString(raw.title);

  if (
    !id ||
    !promptBundleId ||
    !missionId ||
    !storyboardId ||
    !sceneScriptId ||
    !mediaBlueprintId ||
    !title
  ) {
    return null;
  }

  const requests = Array.isArray(raw.requests)
    ? raw.requests.map(sanitizeRequest).filter(Boolean)
    : [];

  return {
    id,
    provider,
    promptBundleId,
    missionId,
    storyboardId,
    sceneScriptId,
    mediaBlueprintId,
    title,
    requests: requests as ProviderRequest[],
    reuseStatus: raw.reuseStatus === "approved" ? "approved" : "draft",
  };
}

async function loadStore(): Promise<ProviderRequestLibraryStore> {
  try {
    const raw = await AsyncStorage.getItem(PROVIDER_REQUEST_LIBRARY_KEY);
    if (!raw) {
      return { version: 1, requestBundles: [] };
    }

    const parsed = JSON.parse(raw);
    const requestBundles = Array.isArray(parsed?.requestBundles)
      ? parsed.requestBundles.map(sanitizeRequestBundle).filter(Boolean)
      : [];

    return {
      version: 1,
      requestBundles: requestBundles as ProviderRequestBundle[],
    };
  } catch {
    return { version: 1, requestBundles: [] };
  }
}

async function saveStore(store: ProviderRequestLibraryStore) {
  await AsyncStorage.setItem(
    PROVIDER_REQUEST_LIBRARY_KEY,
    JSON.stringify({
      version: 1,
      requestBundles: store.requestBundles,
    })
  );
}

export async function loadProviderRequestLibrary(): Promise<ProviderRequestBundle[]> {
  const store = await loadStore();
  return store.requestBundles;
}

export async function upsertProviderRequestLibraryItem(
  requestBundle: ProviderRequestBundle
): Promise<ProviderRequestBundle[]> {
  const store = await loadStore();
  const next = [...store.requestBundles];
  const index = next.findIndex((item) => item.id === requestBundle.id);

  if (index >= 0) {
    next[index] = requestBundle;
  } else {
    next.unshift(requestBundle);
  }

  await saveStore({
    ...store,
    requestBundles: next,
  });

  return next;
}

export async function approveProviderRequestLibraryItem(
  requestBundle: ProviderRequestBundle
): Promise<ProviderRequestBundle[]> {
  return upsertProviderRequestLibraryItem({
    ...requestBundle,
    reuseStatus: "approved",
  });
}
