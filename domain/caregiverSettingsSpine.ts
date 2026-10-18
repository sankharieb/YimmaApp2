import AsyncStorage from "@react-native-async-storage/async-storage";
import type { YimmaCaregiverSettings } from "./coreSpine";
import { DEFAULT_CHILD_ID } from "./childProfileSpine";

const CAREGIVER_SETTINGS_KEY = "yimma.caregiverSettings.v1";

function buildDefaultSettings(childId: string = DEFAULT_CHILD_ID): YimmaCaregiverSettings {
  return {
    childId,
    reducedStimulationMode: false,
    storyGenerationEnabled: true,
    drawingInterpretationEnabled: true,
    localOnlyMode: true,
    allowCloudProcessing: false,
    updatedAt: Date.now(),
  };
}

export async function loadCaregiverSettings(
  childId: string = DEFAULT_CHILD_ID
): Promise<YimmaCaregiverSettings> {
  try {
    const raw = await AsyncStorage.getItem(CAREGIVER_SETTINGS_KEY);
    if (!raw) return buildDefaultSettings(childId);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return buildDefaultSettings(childId);
    return {
      ...buildDefaultSettings(childId),
      ...parsed,
      childId,
      updatedAt: Number.isFinite(Number(parsed.updatedAt)) ? Number(parsed.updatedAt) : Date.now(),
      reducedStimulationMode: Boolean(parsed.reducedStimulationMode),
      storyGenerationEnabled: parsed.storyGenerationEnabled !== false,
      drawingInterpretationEnabled: parsed.drawingInterpretationEnabled !== false,
      localOnlyMode: parsed.localOnlyMode !== false,
      allowCloudProcessing: Boolean(parsed.allowCloudProcessing),
    };
  } catch {
    return buildDefaultSettings(childId);
  }
}

export async function saveCaregiverSettings(
  settings: YimmaCaregiverSettings
): Promise<YimmaCaregiverSettings> {
  const clean: YimmaCaregiverSettings = {
    ...buildDefaultSettings(settings.childId || DEFAULT_CHILD_ID),
    ...settings,
    updatedAt: Date.now(),
    reducedStimulationMode: Boolean(settings.reducedStimulationMode),
    storyGenerationEnabled: settings.storyGenerationEnabled !== false,
    drawingInterpretationEnabled: settings.drawingInterpretationEnabled !== false,
    localOnlyMode: settings.localOnlyMode !== false,
    allowCloudProcessing: Boolean(settings.allowCloudProcessing),
  };
  await AsyncStorage.setItem(CAREGIVER_SETTINGS_KEY, JSON.stringify(clean));
  return clean;
}
