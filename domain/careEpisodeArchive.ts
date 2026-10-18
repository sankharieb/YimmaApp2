import AsyncStorage from "@react-native-async-storage/async-storage";
import { documentDirectory, getInfoAsync, makeDirectoryAsync, readAsStringAsync, writeAsStringAsync } from "expo-file-system/legacy";
const { createCareArchive } = require("../lib/care-episodes/careEpisodeArchive");
// Keep the small shelf index in AsyncStorage; immutable media belongs in persistent
// documents, not Android's size-limited SQLite key/value database or a cache.
const directory = `${documentDirectory}care-episode-archive-v1/`;
const isPayload = (key: string) => /^yimma_care_archive_v1:(local|synthetic):.+:\d+$/.test(key);
const storage = {
  async getItem(key: string) {
    if (!isPayload(key)) return AsyncStorage.getItem(key);
    const path = directory + encodeURIComponent(key);
    return (await getInfoAsync(path)).exists ? readAsStringAsync(path) : AsyncStorage.getItem(key);
  },
  async setItem(key: string, value: string) {
    if (!isPayload(key)) return AsyncStorage.setItem(key, value);
    await makeDirectoryAsync(directory, { intermediates: true });
    await writeAsStringAsync(directory + encodeURIComponent(key), value);
    // Migrate only archive payload keys created by the initial device trial.
    await AsyncStorage.removeItem(key);
  },
};
export const localCareArchive = createCareArchive(storage, "local");
export const syntheticCareArchive = createCareArchive(storage, "synthetic");
