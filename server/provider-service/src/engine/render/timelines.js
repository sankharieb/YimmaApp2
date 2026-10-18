const { clamp, lerp, easeInOut } = require("./math");

function sortKeyframes(keyframes) {
  return [...keyframes].sort((a, b) => Number(a.at || 0) - Number(b.at || 0));
}

function getEase(name) {
  if (name === "linear") {
    return (t) => clamp(t, 0, 1);
  }
  return easeInOut;
}

function valueAt(progress, track, fallback = 0) {
  if (track == null) return fallback;
  if (typeof track === "number") return track;
  const keyframes = Array.isArray(track) ? track : track.keyframes;
  if (!Array.isArray(keyframes) || !keyframes.length) return fallback;
  const ordered = sortKeyframes(keyframes);
  const p = clamp(progress, 0, 1);
  if (p <= Number(ordered[0].at || 0)) {
    return Number(ordered[0].value ?? fallback);
  }
  for (let index = 1; index < ordered.length; index += 1) {
    const prev = ordered[index - 1];
    const next = ordered[index];
    const prevAt = Number(prev.at || 0);
    const nextAt = Number(next.at || 0);
    if (p <= nextAt) {
      const span = Math.max(0.0001, nextAt - prevAt);
      const local = (p - prevAt) / span;
      const ease = getEase(next.ease || track.ease || "inOut");
      return lerp(Number(prev.value ?? fallback), Number(next.value ?? fallback), ease(local));
    }
  }
  return Number(ordered[ordered.length - 1].value ?? fallback);
}

function revealTrack(start, end, from = 0, to = 1) {
  return {
    keyframes: [
      { at: 0, value: from },
      { at: start, value: from },
      { at: end, value: to },
    ],
  };
}

function fadeTrack(start, end, from = 1, to = 0) {
  return revealTrack(start, end, from, to);
}

function driftTrack(start, peak, end, amplitude) {
  return {
    keyframes: [
      { at: 0, value: 0 },
      { at: start, value: 0 },
      { at: peak, value: amplitude },
      { at: end, value: amplitude * 0.75 },
      { at: 1, value: amplitude },
    ],
  };
}

function pulseTrack(start, end, base, peak) {
  return {
    keyframes: [
      { at: 0, value: base },
      { at: start, value: base },
      { at: (start + end) / 2, value: peak },
      { at: end, value: base },
      { at: 1, value: peak },
    ],
  };
}

function createDefaultTimeline(sceneSpec) {
  return {
    sky: {
      brighten: revealTrack(sceneSpec.skyBrightenStart ?? 0.12, sceneSpec.skyBrightenEnd ?? 0.56),
      cloudDrift: driftTrack(0.05, 0.45, 1, sceneSpec.cloudDriftPx || 88),
      cloudOpacity: fadeTrack(0.2, 1, 0.44, 0.2),
      warmGlow: revealTrack(0.12, 0.56, 0.1, 0.44),
    },
    weather: {
      rainOpacity:
        sceneSpec.weather === "clear"
          ? 0
          : fadeTrack(sceneSpec.rainFadeStart ?? 0.05, sceneSpec.rainFadeEnd ?? 0.24, 0.85, 0),
      dropOffset: driftTrack(0, 0.5, 1, 10),
    },
    sun: {
      reveal: revealTrack(sceneSpec.sunRevealStart ?? 0.22, sceneSpec.sunRevealEnd ?? 0.46),
      radius: revealTrack(sceneSpec.sunRevealStart ?? 0.22, sceneSpec.sunRevealEnd ?? 0.46, 0, 28),
      pulse: pulseTrack(0.2, 0.8, 1, 1.028),
    },
    world: {
      hillReveal: revealTrack(sceneSpec.hillRevealStart ?? 0.2, sceneSpec.hillRevealEnd ?? 0.34),
      houseReveal: revealTrack(sceneSpec.houseRevealStart ?? 0.28, sceneSpec.houseRevealEnd ?? 0.46),
      treeReveal: revealTrack(sceneSpec.treeRevealStart ?? 0.32, sceneSpec.treeRevealEnd ?? 0.52),
      settleReveal: revealTrack(sceneSpec.settleRevealStart ?? 0.44, sceneSpec.settleRevealEnd ?? 1),
      pathReveal: revealTrack(sceneSpec.pathRevealStart ?? 0.46, sceneSpec.pathRevealEnd ?? 0.7),
      hillLift: fadeTrack(sceneSpec.hillRevealStart ?? 0.2, sceneSpec.hillRevealEnd ?? 0.34, 90, 0),
    },
    hero: {
      reveal: revealTrack(sceneSpec.heroRevealStart ?? 0.08, sceneSpec.heroRevealEnd ?? 0.38),
      rise: revealTrack(sceneSpec.heroLiftStart ?? 0.2, sceneSpec.heroLiftEnd ?? 0.5, 0, sceneSpec.heroRisePx || 6),
      sway: driftTrack(0.05, 0.5, 1, sceneSpec.heroSwayPx || 1.4),
      glow: revealTrack(sceneSpec.heroGlowStart ?? 0.16, sceneSpec.heroGlowEnd ?? 0.48, 0.16, 0.58),
      bounce: pulseTrack(0.48, 1, 1, 1 + (sceneSpec.heroBounceFactor || 0.00035) * 120),
      sparkleReveal: revealTrack(sceneSpec.sparkleRevealStart ?? 0.62, 1),
      sheenReveal: revealTrack(sceneSpec.sheenRevealStart ?? 0.4, sceneSpec.sheenRevealEnd ?? 0.76),
      sparkleDrift: driftTrack(0.62, 0.84, 1, 72),
    },
  };
}

function evaluateTimeline(progress, sceneSpec) {
  const graph = sceneSpec.timelineGraph || createDefaultTimeline(sceneSpec);
  return {
    skyBrighten: valueAt(progress, graph.sky?.brighten, 0),
    cloudDrift: valueAt(progress, graph.sky?.cloudDrift, 24),
    cloudOpacity: valueAt(progress, graph.sky?.cloudOpacity, 0.44),
    warmGlowOpacity: valueAt(progress, graph.sky?.warmGlow, 0.1),
    rainOpacity: valueAt(progress, graph.weather?.rainOpacity, 0),
    dropOffset: valueAt(progress, graph.weather?.dropOffset, 0),
    sunReveal: valueAt(progress, graph.sun?.reveal, 0),
    sunRadiusBoost: valueAt(progress, graph.sun?.radius, 0),
    sunPulse: valueAt(progress, graph.sun?.pulse, 1),
    hillReveal: valueAt(progress, graph.world?.hillReveal, 0),
    houseReveal: valueAt(progress, graph.world?.houseReveal, 0),
    treeReveal: valueAt(progress, graph.world?.treeReveal, 0),
    settleReveal: valueAt(progress, graph.world?.settleReveal, 0),
    pathReveal: valueAt(progress, graph.world?.pathReveal, 0),
    hillLift: valueAt(progress, graph.world?.hillLift, 0),
    heroReveal: valueAt(progress, graph.hero?.reveal, 0),
    heroRise: valueAt(progress, graph.hero?.rise, 0),
    heroSway: valueAt(progress, graph.hero?.sway, 0),
    heroGlow: valueAt(progress, graph.hero?.glow, 0.16),
    heroBounce: valueAt(progress, graph.hero?.bounce, 1),
    sparkleReveal: valueAt(progress, graph.hero?.sparkleReveal, 0),
    sheenReveal: valueAt(progress, graph.hero?.sheenReveal, 0),
    sparkleDrift: valueAt(progress, graph.hero?.sparkleDrift, 0),
  };
}

module.exports = {
  createDefaultTimeline,
  evaluateTimeline,
  valueAt,
};
