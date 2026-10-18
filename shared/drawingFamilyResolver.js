"use strict";

const {
  getDrawingCategoryDefaults,
  getDrawingObjectRegistryEntry,
  isProtectedDrawingSubject,
  normalizeRegistrySubject,
} = require("./drawingObjectRegistry");

function normalizeSubjectList(list) {
  return Array.isArray(list)
    ? list.map((item) => normalizeRegistrySubject(item)).filter(Boolean)
    : [];
}

function buildAlternateConfidenceMap(alternates) {
  const map = new Map();
  for (const item of Array.isArray(alternates) ? alternates : []) {
    const subject = normalizeRegistrySubject(item && item.label);
    const confidence = Number(item && item.confidence);
    if (!subject || subject === "unknown") continue;
    map.set(subject, Math.max(map.get(subject) || 0, Number.isFinite(confidence) ? confidence : 0));
  }
  return map;
}

function toHeroCompositionProfile(subject, category) {
  const registryEntry = getDrawingObjectRegistryEntry(subject);
  if (registryEntry && registryEntry.heroCompositionProfile) {
    return registryEntry.heroCompositionProfile;
  }
  const categoryDefaults = getDrawingCategoryDefaults(category);
  return categoryDefaults.heroCompositionProfile || "hero_balanced";
}

function resolveRouteFamily(registryEntry, supportedAsyncSubjects) {
  const exactSubject = normalizeRegistrySubject(registryEntry?.subject);
  const providerFamily = normalizeRegistrySubject(registryEntry?.providerFamily);
  const fallbackFamily = normalizeRegistrySubject(registryEntry?.fallbackFamily);
  if (exactSubject !== "unknown" && supportedAsyncSubjects.has(exactSubject) && providerFamily === exactSubject) {
    return exactSubject;
  }
  if (providerFamily !== "unknown" && supportedAsyncSubjects.has(providerFamily)) return providerFamily;
  if (fallbackFamily !== "unknown" && supportedAsyncSubjects.has(fallbackFamily)) return fallbackFamily;
  return "";
}

function buildDecision(subject, reason, fallbackMode, supportedAsyncSubjects) {
  const normalizedSubject = normalizeRegistrySubject(subject);
  const registryEntry = getDrawingObjectRegistryEntry(normalizedSubject);
  const category = registryEntry ? registryEntry.category : "imagination";
  const requestedAsyncSubject = registryEntry
    ? resolveRouteFamily(registryEntry, supportedAsyncSubjects)
    : "";
  const animationFamily =
    requestedAsyncSubject ||
    normalizeRegistrySubject(registryEntry?.providerFamily) ||
    normalizeRegistrySubject(registryEntry?.fallbackFamily) ||
    "";
  return {
    requestedAsyncSubject,
    exactSubject: normalizedSubject === "unknown" ? "" : normalizedSubject,
    category,
    animationFamily,
    worldProfile: registryEntry?.worldProfile || registryEntry?.environment || "creative_canvas",
    communicationGoal:
      registryEntry?.communicationGoal ||
      registryEntry?.childStory?.communicationGoal ||
      "help the child imagine what happens next",
    heroCompositionProfile: toHeroCompositionProfile(normalizedSubject, category),
    fallbackMode,
    protectedSubject: isProtectedDrawingSubject(normalizedSubject),
    decisionReason: reason,
  };
}

function buildCategoryDecision(category, reason) {
  const categoryDefaults = getDrawingCategoryDefaults(category);
  const fallbackFamily = normalizeRegistrySubject(categoryDefaults.categoryFallbackFamily);
  return {
    requestedAsyncSubject: fallbackFamily !== "unknown" ? fallbackFamily : "",
    exactSubject: "",
    category: String(category || "imagination"),
    animationFamily: fallbackFamily !== "unknown" ? fallbackFamily : "",
    worldProfile: categoryDefaults.worldProfile || "creative_canvas",
    communicationGoal:
      categoryDefaults.communicationGoal || "help the child imagine what happens next",
    heroCompositionProfile: categoryDefaults.heroCompositionProfile || "hero_balanced",
    fallbackMode: "category_family",
    protectedSubject: false,
    decisionReason: reason,
  };
}

function deriveCategoryFallback(recognitionPrimary, recognizedSubjects, personMeaningfulCandidate, registryCategoryHint) {
  if (personMeaningfulCandidate) return "person_social";
  if (registryCategoryHint && registryCategoryHint !== "imagination") return registryCategoryHint;
  const ordered = [recognitionPrimary, ...normalizeSubjectList(recognizedSubjects)];
  for (const subject of ordered) {
    if (!subject || subject === "unknown") continue;
    const entry = getDrawingObjectRegistryEntry(subject);
    if (entry && entry.category) return entry.category;
  }
  return "imagination";
}

function carDogConflictDecision(args) {
  const {
    recognized,
    recognitionPrimary,
    carAlternateConfidence,
    dogAlternateConfidence,
    supportedAsyncSubjects,
    carDogTraits,
  } = args;

  const carPresent = recognized.includes("car");
  const dogPresent = recognized.includes("dog");
  if (!carPresent || !dogPresent) return null;

  const traits = carDogTraits && typeof carDogTraits === "object" ? carDogTraits : {};
  const carScore = Math.max(0, Math.min(1, Number(traits.carScore) || 0));
  const dogScore = Math.max(0, Math.min(1, Number(traits.dogScore) || 0));
  const wheelEvidence = Math.max(0, Math.min(1, Number(traits.wheelEvidence) || 0));
  const lowWideBodyEvidence = Math.max(0, Math.min(1, Number(traits.lowWideBodyEvidence) || 0));
  const baselineEvidence = Math.max(0, Math.min(1, Number(traits.baselineEvidence) || 0));
  const limbEvidence = Math.max(0, Math.min(1, Number(traits.limbEvidence) || 0));
  const headBodyEvidence = Math.max(0, Math.min(1, Number(traits.headBodyEvidence) || 0));
  const tailEarEvidence = Math.max(0, Math.min(1, Number(traits.tailEarEvidence) || 0));
  const animalPostureEvidence = Math.max(0, Math.min(1, Number(traits.animalPostureEvidence) || 0));
  const scoreDelta = carScore - dogScore;
  const carPrimary = recognitionPrimary === "car";
  const dogPrimary = recognitionPrimary === "dog";
  const carAltStrong = carAlternateConfidence >= 0.22;
  const dogAltStrong = dogAlternateConfidence >= 0.22;
  const carShapeStrong =
    wheelEvidence >= 0.55 &&
    (lowWideBodyEvidence >= 0.5 || baselineEvidence >= 0.45);
  const dogShapeStrong =
    limbEvidence >= 0.45 &&
    (headBodyEvidence >= 0.5 || tailEarEvidence >= 0.38 || animalPostureEvidence >= 0.55);
  const bothWeak =
    carScore < 0.52 &&
    dogScore < 0.52 &&
    !carPrimary &&
    !dogPrimary &&
    !carAltStrong &&
    !dogAltStrong;
  const closeScores = Math.abs(scoreDelta) < 0.14;

  if (carPrimary && (carScore >= dogScore - 0.08 || carShapeStrong)) {
    return buildDecision("car", "car_dog_conflict_clear_car_primary", "exact_family", supportedAsyncSubjects);
  }
  if (dogPrimary && (dogScore >= carScore - 0.08 || dogShapeStrong)) {
    return buildDecision("dog", "car_dog_conflict_clear_dog_primary", "exact_family", supportedAsyncSubjects);
  }
  if (
    carAltStrong &&
    carAlternateConfidence >= dogAlternateConfidence + 0.08 &&
    (carScore >= dogScore - 0.06 || carShapeStrong)
  ) {
    return buildDecision("car", "car_dog_conflict_clear_car_alternate", "exact_family", supportedAsyncSubjects);
  }
  if (
    dogAltStrong &&
    dogAlternateConfidence >= carAlternateConfidence + 0.08 &&
    (dogScore >= carScore - 0.06 || dogShapeStrong)
  ) {
    return buildDecision("dog", "car_dog_conflict_clear_dog_alternate", "exact_family", supportedAsyncSubjects);
  }
  if (
    carScore >= 0.62 &&
    scoreDelta >= 0.14 &&
    (carShapeStrong || (wheelEvidence >= 0.52 && baselineEvidence >= 0.34))
  ) {
    return buildDecision("car", "car_dog_conflict_car_score_wins", "exact_family", supportedAsyncSubjects);
  }
  if (
    dogScore >= 0.62 &&
    scoreDelta <= -0.14 &&
    (dogShapeStrong || (headBodyEvidence >= 0.52 && animalPostureEvidence >= 0.48))
  ) {
    return buildDecision("dog", "car_dog_conflict_dog_score_wins", "exact_family", supportedAsyncSubjects);
  }

  if (bothWeak || closeScores || (carShapeStrong && dogShapeStrong)) {
    return buildCategoryDecision("imagination", "car_dog_conflict_ambiguous_safe_fallback");
  }

  return null;
}

function resolveDrawingFamilyDecision(input) {
  const supportedAsyncSubjects = new Set(normalizeSubjectList(input?.supportedAsyncSubjects));
  const plannedSubject = normalizeRegistrySubject(input?.plannedSubject);
  const subjectGuess = normalizeRegistrySubject(input?.subjectGuess);
  const recognitionPrimary = normalizeRegistrySubject(input?.recognitionPrimary);
  const recognized = normalizeSubjectList(input?.recognizedSubjects);
  const recognitionAlternates = normalizeSubjectList(input?.recognitionAlternates);
  const alternateConfidenceMap = buildAlternateConfidenceMap(input?.alternateLabels);
  const subjectLocked = input?.subjectLocked === true;
  const subjectConfidence = Number(input?.subjectConfidence) || 0;
  const recognitionConfidence = Number(input?.recognitionConfidence) || 0;
  const threshold = Number(input?.confidenceThreshold) || 0.6;
  const strongPersonFigure = input?.strongPersonFigure === true;
  const loosePersonFigure = input?.loosePersonFigure === true;
  const strongCarFigure = input?.strongCarFigure === true;
  const strongDogFigure = input?.strongDogFigure === true;
  const strongFlowerFigure = input?.strongFlowerFigure === true;
  const strongHouseFigure = input?.strongHouseFigure === true;
  const wavesCandidate = input?.wavesCandidate === true;
  const rainbowArchCount = Number(input?.rainbowArchCount) || 0;
  const uniqueStrokeColors = Number(input?.uniqueStrokeColors) || 0;
  const dogAlternateConfidence = Number(input?.dogAlternateConfidence) || 0;
  const carAlternateConfidence = Number(input?.carAlternateConfidence) || 0;
  const personAlternateConfidence = Number(input?.personAlternateConfidence) || 0;
  const carDogTraits =
    input?.carDogTraits && typeof input.carDogTraits === "object" ? input.carDogTraits : null;
  const preferredRegistryEntry = getDrawingObjectRegistryEntry(recognitionPrimary || subjectGuess || plannedSubject || "unknown");
  const registryCategoryHint = preferredRegistryEntry?.category || "";
  const recognitionPrimaryEntry = getDrawingObjectRegistryEntry(recognitionPrimary || "unknown");

  if (subjectLocked && supportedAsyncSubjects.has(plannedSubject)) {
    return buildDecision(plannedSubject, "locked_planned_subject", "exact_family", supportedAsyncSubjects);
  }
  if (subjectLocked && supportedAsyncSubjects.has(subjectGuess)) {
    return buildDecision(subjectGuess, "locked_subject_guess", "exact_family", supportedAsyncSubjects);
  }
  if (subjectConfidence >= threshold) {
    if (supportedAsyncSubjects.has(plannedSubject)) {
      return buildDecision(plannedSubject, "high_confidence_planned_subject", "exact_family", supportedAsyncSubjects);
    }
    if (supportedAsyncSubjects.has(subjectGuess)) {
      return buildDecision(subjectGuess, "high_confidence_subject_guess", "exact_family", supportedAsyncSubjects);
    }
  }

  const recognizedAsync =
    subjectConfidence >= threshold
      ? recognized.find((item) => supportedAsyncSubjects.has(item)) || ""
      : "";
  if (recognizedAsync) {
    return buildDecision(recognizedAsync, "high_confidence_recognized_subject", "exact_family", supportedAsyncSubjects);
  }

  const personMeaningfulCandidate =
    recognized.includes("person") &&
    (strongPersonFigure ||
      loosePersonFigure ||
      recognitionPrimary === "person" ||
      personAlternateConfidence >= 0.14 ||
      recognitionAlternates.includes("person"));
  const strongCarRecognitionCandidate =
    recognized.includes("car") &&
    (recognitionPrimary === "car" || carAlternateConfidence >= 0.22);
  const shapeOnlyCarCandidate =
    recognized.includes("car") &&
    strongCarFigure &&
    recognitionPrimary !== "car" &&
    carAlternateConfidence < 0.22;
  const strongCarCandidate = strongCarRecognitionCandidate || shapeOnlyCarCandidate;
  const weakCarCandidate =
    recognized.includes("car") &&
    !strongCarCandidate &&
    (wavesCandidate || recognitionAlternates.includes("car"));
  const dogMeaningfulCandidate =
    recognized.includes("dog") &&
    (recognitionPrimary === "dog" ||
      dogAlternateConfidence >= 0.22 ||
      recognitionAlternates.includes("dog") ||
      strongDogFigure);

  if (personMeaningfulCandidate && !strongCarCandidate) {
    return buildDecision("person", "meaningful_person_blocks_weak_car", "exact_family", supportedAsyncSubjects);
  }
  const carDogConflict = carDogConflictDecision({
    recognized,
    recognitionPrimary,
    carAlternateConfidence,
    dogAlternateConfidence,
    supportedAsyncSubjects,
    carDogTraits,
  });
  if (carDogConflict) {
    return carDogConflict;
  }
  if (strongCarCandidate) {
    return buildDecision("car", "strong_car_candidate", "exact_family", supportedAsyncSubjects);
  }
  if (dogMeaningfulCandidate && !weakCarCandidate) {
    return buildDecision("dog", "meaningful_dog_candidate", "exact_family", supportedAsyncSubjects);
  }
  if (weakCarCandidate && !personMeaningfulCandidate) {
    return buildDecision("car", "weak_car_rescue", "exact_family", supportedAsyncSubjects);
  }
  if (recognized.includes("flower") && strongFlowerFigure) {
    return buildDecision("flower", "strong_flower_candidate", "exact_family", supportedAsyncSubjects);
  }
  if (recognized.includes("house") && strongHouseFigure) {
    return buildDecision("house", "strong_house_candidate", "exact_family", supportedAsyncSubjects);
  }
  if (personMeaningfulCandidate) {
    return buildDecision("person", "person_meaningful_candidate", "exact_family", supportedAsyncSubjects);
  }

  if (recognitionConfidence >= threshold && supportedAsyncSubjects.has(recognitionPrimary)) {
    return buildDecision(recognitionPrimary, "high_confidence_recognition_primary", "exact_family", supportedAsyncSubjects);
  }
  const meaningfulSupportedExactSubjects = [];
  for (const subject of [recognitionPrimary, ...recognized, ...recognitionAlternates]) {
    const clean = normalizeRegistrySubject(subject);
    if (!clean || clean === "unknown" || !supportedAsyncSubjects.has(clean) || meaningfulSupportedExactSubjects.includes(clean)) {
      continue;
    }
    meaningfulSupportedExactSubjects.push(clean);
  }
  for (const subject of meaningfulSupportedExactSubjects) {
    if (subject === "person" || subject === "car" || subject === "dog" || subject === "flower" || subject === "house" || subject === "rainbow") {
      continue;
    }
    const subjectEntry = getDrawingObjectRegistryEntry(subject);
    const alternateConfidence = alternateConfidenceMap.get(subject) || 0;
    const categoryAligned =
      subjectEntry &&
      recognitionPrimaryEntry &&
      subjectEntry.category &&
      subjectEntry.category === recognitionPrimaryEntry.category &&
      recognitionPrimary !== "unknown";
    const meaningfulSupport =
      recognitionPrimary === subject ||
      alternateConfidence >= 0.16 ||
      (recognized.includes(subject) && categoryAligned && subjectConfidence >= Math.max(0.32, threshold * 0.55));
    if (meaningfulSupport) {
      return buildDecision(subject, "meaningful_supported_exact_candidate", "exact_family", supportedAsyncSubjects);
    }
  }
  const meaningfulFallbackSubjects = [];
  for (const subject of [recognitionPrimary, ...recognized, ...recognitionAlternates]) {
    const clean = normalizeRegistrySubject(subject);
    const entry = getDrawingObjectRegistryEntry(clean);
    if (
      !clean ||
      clean === "unknown" ||
      !entry ||
      !entry.fallbackFamily ||
      supportedAsyncSubjects.has(clean) ||
      meaningfulFallbackSubjects.includes(clean)
    ) {
      continue;
    }
    meaningfulFallbackSubjects.push(clean);
  }
  for (const subject of meaningfulFallbackSubjects) {
    const subjectEntry = getDrawingObjectRegistryEntry(subject);
    const alternateConfidence = alternateConfidenceMap.get(subject) || 0;
    const categoryAligned =
      subjectEntry &&
      recognitionPrimaryEntry &&
      subjectEntry.category &&
      subjectEntry.category === recognitionPrimaryEntry.category &&
      recognitionPrimary !== "unknown";
    const meaningfulSupport =
      recognitionPrimary === subject ||
      alternateConfidence >= 0.16 ||
      (recognized.includes(subject) && (categoryAligned || subjectConfidence >= Math.max(0.3, threshold * 0.5)));
    if (meaningfulSupport) {
      return buildDecision(subject, "meaningful_exact_fallback_family", "fallback_family", supportedAsyncSubjects);
    }
  }
  if (loosePersonFigure) {
    return buildDecision("person", "loose_child_figure_rescue", "exact_family", supportedAsyncSubjects);
  }
  if (strongCarFigure && !loosePersonFigure) {
    return buildDecision("car", "strong_car_shape_fallback", "exact_family", supportedAsyncSubjects);
  }
  if (strongFlowerFigure) {
    return buildDecision("flower", "strong_flower_shape_fallback", "exact_family", supportedAsyncSubjects);
  }
  if (strongHouseFigure) {
    return buildDecision("house", "strong_house_shape_fallback", "exact_family", supportedAsyncSubjects);
  }
  if (strongPersonFigure) {
    return buildDecision("person", "strong_person_shape_fallback", "exact_family", supportedAsyncSubjects);
  }
  if (rainbowArchCount >= 1 && uniqueStrokeColors >= 3) {
    return buildDecision("rainbow", "rainbow_arch_fallback", "exact_family", supportedAsyncSubjects);
  }

  const categoryFallback = deriveCategoryFallback(
    recognitionPrimary,
    recognized,
    personMeaningfulCandidate,
    registryCategoryHint
  );
  if (categoryFallback && categoryFallback !== "imagination") {
    return buildCategoryDecision(categoryFallback, "meaningful_category_fallback");
  }
  return buildCategoryDecision("imagination", "prefer_unknown_or_category_over_wrong_exact");
}

module.exports = {
  resolveDrawingFamilyDecision,
};
