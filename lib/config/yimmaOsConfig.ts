import Constants from "expo-constants";

export const YIMMA_OS_DEFAULT_API_URL = "http://127.0.0.1:3002";
export const YIMMA_OS_ANDROID_EMULATOR_API_URL = "http://10.0.2.2:3002";
export const OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? null;
export const OPENAI_ADAPTER_ENABLED = Boolean(OPENAI_API_KEY);

export const YIMMA_OS_ENABLED =
  String(process.env.EXPO_PUBLIC_YIMMA_OS_ENABLED || "")
    .trim()
    .toLowerCase() === "true";

function normalizeConfiguredUrl(value?: string | null) {
  return String(value ?? "").trim();
}

function extractHostFromUri(value?: string | null) {
  const raw = String(value ?? "").trim();
  if (!raw) {
    return null;
  }
  const match = raw.match(/^[a-z]+:\/\/([^/:?#]+)/i);
  return match?.[1] || null;
}

function detectExpoHostIp() {
  const expoGoConfig = Constants.expoGoConfig as { debuggerHost?: string } | null;
  const hostCandidates = [
    Constants.expoConfig?.hostUri,
    expoGoConfig?.debuggerHost,
    Constants.linkingUri,
    Constants.experienceUrl,
  ];

  for (const candidate of hostCandidates) {
    const host = extractHostFromUri(candidate);
    if (host && host !== "127.0.0.1" && host !== "localhost") {
      return host;
    }
  }

  return null;
}

export function getYimmaOsApiDiagnostics(rawValue?: string) {
  const configuredApiUrl = normalizeConfiguredUrl(rawValue ?? process.env.EXPO_PUBLIC_YIMMA_OS_API_URL);
  const detectedExpoHostIp = detectExpoHostIp();
  const autoResolvedApiUrl = detectedExpoHostIp ? `http://${detectedExpoHostIp}:3002` : null;
  const resolvedApiUrl = configuredApiUrl || autoResolvedApiUrl || YIMMA_OS_DEFAULT_API_URL;

  return {
    configuredApiUrl,
    detectedExpoHostIp,
    autoResolvedApiUrl,
    resolvedApiUrl,
    fallbackApiUrl: YIMMA_OS_DEFAULT_API_URL,
  };
}

export function resolveYimmaOsApiUrl(rawValue?: string) {
  const diagnostics = getYimmaOsApiDiagnostics(rawValue);
  console.log("[YIMMA OS] API diagnostics:", {
    configuredApiUrl: diagnostics.configuredApiUrl || null,
    detectedExpoHostIp: diagnostics.detectedExpoHostIp,
    autoResolvedApiUrl: diagnostics.autoResolvedApiUrl,
    resolvedApiUrl: diagnostics.resolvedApiUrl,
  });
  return diagnostics.resolvedApiUrl;
}

// Resolution order:
// 1. explicit function argument
// 2. EXPO_PUBLIC_YIMMA_OS_API_URL from Expo runtime env
// 3. Expo development host LAN IP (best for physical device over Wi-Fi)
// 4. localhost fallback (best for adb reverse)
// Android emulator may need: http://10.0.2.2:3002
export const YIMMA_OS_API_URL = resolveYimmaOsApiUrl();
