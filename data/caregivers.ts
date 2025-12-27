// data/caregivers.ts
// Caregiver profiles storage + simple JSON export/import.
// No external deps beyond AsyncStorage.

import AsyncStorage from "@react-native-async-storage/async-storage";

export type Caregiver = {
  id: string;            // stable id
  name: string;
  relationship?: string; // e.g., Mom, Dad, Clinician, Teacher
  email?: string;
  phone?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
};

const LIST_KEY = "yimma.caregivers.v1:list";        // string[] of ids
const ITEM_KEY = (id: string) => `yimma.caregivers.v1:item:${id}`;
const ACTIVE_KEY = "yimma.caregivers.v1:active";

export async function listCaregivers(): Promise<Caregiver[]> {
  try {
    const raw = await AsyncStorage.getItem(LIST_KEY);
    const ids: string[] = raw ? JSON.parse(raw) : [];
    const out: Caregiver[] = [];
    for (const id of ids) {
      const item = await AsyncStorage.getItem(ITEM_KEY(id));
      if (item) out.push(JSON.parse(item));
    }
    // newest first
    out.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return out;
  } catch {
    return [];
  }
}

export async function getActiveCaregiverId(): Promise<string | undefined> {
  try {
    const id = await AsyncStorage.getItem(ACTIVE_KEY);
    return id || undefined;
  } catch {
    return undefined;
  }
}

export async function setActiveCaregiverId(id?: string) {
  if (!id) {
    await AsyncStorage.removeItem(ACTIVE_KEY);
  } else {
    await AsyncStorage.setItem(ACTIVE_KEY, id);
  }
}

function genId() {
  return `cg_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

export async function upsertCaregiver(input: Partial<Caregiver> & { name: string; id?: string }): Promise<Caregiver> {
  const now = Date.now();
  const id = input.id || genId();
  const existingRaw = await AsyncStorage.getItem(ITEM_KEY(id));
  const base: Caregiver = existingRaw
    ? JSON.parse(existingRaw)
    : { id, name: input.name, createdAt: now, updatedAt: now };
  const next: Caregiver = {
    ...base,
    ...input,
    name: input.name || base.name,
    updatedAt: now,
  };
  await AsyncStorage.setItem(ITEM_KEY(id), JSON.stringify(next));

  // ensure in list
  const rawList = await AsyncStorage.getItem(LIST_KEY);
  const ids: string[] = rawList ? JSON.parse(rawList) : [];
  if (!ids.includes(id)) {
    ids.unshift(id);
    await AsyncStorage.setItem(LIST_KEY, JSON.stringify(ids.slice(0, 200)));
  }
  return next;
}

export async function deleteCaregiver(id: string): Promise<void> {
  const rawList = await AsyncStorage.getItem(LIST_KEY);
  const ids: string[] = rawList ? JSON.parse(rawList) : [];
  const nextIds = ids.filter((x) => x !== id);
  await AsyncStorage.setItem(LIST_KEY, JSON.stringify(nextIds));
  await AsyncStorage.removeItem(ITEM_KEY(id));
  const active = await getActiveCaregiverId();
  if (active === id) await setActiveCaregiverId(undefined);
}

// ---------- Export / Import ----------

export type CaregiverExport = {
  version: 1;
  exportedAt: number;
  active?: string;
  caregivers: Caregiver[];
};

export async function exportCaregivers(): Promise<CaregiverExport> {
  const caregivers = await listCaregivers();
  const active = await getActiveCaregiverId();
  return {
    version: 1,
    exportedAt: Date.now(),
    active,
    caregivers,
  };
}

export async function importCaregivers(payload: CaregiverExport) {
  if (!payload || payload.version !== 1 || !Array.isArray(payload.caregivers)) {
    throw new Error("Invalid import file.");
  }
  // Replace everything (simple v1 strategy)
  await AsyncStorage.setItem(
    LIST_KEY,
    JSON.stringify(payload.caregivers.map((c) => c.id).slice(0, 200))
  );
  for (const c of payload.caregivers) {
    await AsyncStorage.setItem(ITEM_KEY(c.id), JSON.stringify(c));
  }
  await setActiveCaregiverId(payload.active);
}






