/* global __dirname */
const fs = require("fs");
const path = require("path");

const CHARACTER_DNA_PATH = path.resolve(__dirname, "character-dna.json");

function readCharacterDna() {
  const raw = fs.readFileSync(CHARACTER_DNA_PATH, "utf8");
  return JSON.parse(raw);
}

function resolveWorkspacePath(relativePath) {
  return path.resolve(__dirname, "..", "..", relativePath);
}

function getProviderCapabilities({ provider, providerModel }) {
  if (provider === "openai") {
    const supportsReferenceConditioning =
      typeof providerModel === "string" && providerModel.trim().toLowerCase() === "gpt-image-1";

    return {
      supportsSingleReference: true,
      supportsMultipleReferences: false,
      supportsReferenceConditioning,
      providerSupportsMultipleReferences: false,
      providerMaximumReferenceImages: 1,
    };
  }

  return {
    supportsSingleReference: true,
    supportsMultipleReferences: false,
    supportsReferenceConditioning: false,
    providerSupportsMultipleReferences: false,
    providerMaximumReferenceImages: 1,
  };
}

function loadCanonicalAssets() {
  const dna = readCharacterDna();
  const basePath = resolveWorkspacePath(dna.canonicalAssetBasePath);
  const fallbackPath = resolveWorkspacePath(dna.fallbackReferencePath);
  const assetEntries = Object.entries(dna.canonicalAssets || {}).map(([id, fileName]) => {
    const resolvedPath = path.resolve(basePath, fileName);
    const exists = fs.existsSync(resolvedPath);
    return {
      id,
      fileName,
      resolvedPath,
      exists,
    };
  });

  const loadedAssets = assetEntries.filter((entry) => entry.exists);
  const missingCanonicalAssets = assetEntries
    .filter((entry) => !entry.exists)
    .map((entry) => entry.fileName);
  const frontAsset = loadedAssets.find((entry) => entry.id === "front");
  const canonicalFallbackUsed = !frontAsset;
  const fallbackAssetPath = fallbackPath;
  const primaryReferencePath =
    frontAsset?.resolvedPath || (fs.existsSync(fallbackAssetPath) ? fallbackAssetPath : null);

  return {
    dna,
    basePath,
    fallbackAssetPath,
    assetEntries,
    loadedAssets,
    missingCanonicalAssets,
    canonicalFallbackUsed,
    primaryReferencePath,
    referencePackVersion: dna.version,
    characterDnaVersion: dna.version,
    characterId: dna.characterId,
  };
}

function selectReferences({ provider, providerModel }) {
  const canonical = loadCanonicalAssets();
  const providerCapabilities = getProviderCapabilities({ provider, providerModel });

  const preferredLoadedAssets = canonical.dna.preferredReferenceOrder
    .map((id) => canonical.loadedAssets.find((entry) => entry.id === id))
    .filter(Boolean);

  let selectedAssets = [];
  let referenceSelectionReason = "";

  if (
    providerCapabilities.providerSupportsMultipleReferences &&
    preferredLoadedAssets.length > 0
  ) {
    selectedAssets = preferredLoadedAssets.slice(0, providerCapabilities.providerMaximumReferenceImages);
    referenceSelectionReason =
      "Provider supports multiple references, so canonical assets were selected in preferred order.";
  } else if (canonical.primaryReferencePath) {
    const primaryAsset =
      preferredLoadedAssets[0] ||
      canonical.loadedAssets.find((entry) => entry.resolvedPath === canonical.primaryReferencePath) ||
      {
        id: "fallback_reference",
        fileName: path.basename(canonical.primaryReferencePath),
        resolvedPath: canonical.primaryReferencePath,
      };

    selectedAssets = [primaryAsset];
    referenceSelectionReason = canonical.canonicalFallbackUsed
      ? "Canonical front asset was unavailable, so the manager fell back to mascot_idle.png."
      : "Provider supports one reference image, so the canonical front asset was selected.";
  } else {
    referenceSelectionReason =
      "No canonical asset or fallback asset could be resolved, so no reference image was selected.";
  }

  return {
    ...canonical,
    providerCapabilities,
    selectedReferenceIds: selectedAssets.map((entry) => entry.id),
    selectedReferencePaths: selectedAssets.map((entry) => entry.resolvedPath),
    selectedReferenceCount: selectedAssets.length,
    referenceSelectionReason,
  };
}

module.exports = {
  readCharacterDna,
  getProviderCapabilities,
  loadCanonicalAssets,
  selectReferences,
};
