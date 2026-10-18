// ai/musicRegistry.ts
// ✅ Single source of truth for ALL music assets (static requires)

export const MUSIC_TRACKS: Record<string, any> = {
  // reveal (background loops)
  dream: require("../assets/audio/reveal/dream_01.mp3"),
  calm: require("../assets/audio/reveal/calm_01.mp3"),
  soft: require("../assets/audio/reveal/soft_01.mp3"),
  mystery: require("../assets/audio/reveal/mystery_01.mp3"),

  // magic (loops/pops)
  magic_loop: require("../assets/audio/magic_loop.mp3"),
  magic_pop: require("../assets/audio/magic_pop.mp3"),

  // magic (short fx/loops)
  bounce: require("../assets/audio/magic/bounce_01.mp3"),
  happy: require("../assets/audio/magic/happy_01.mp3"),
  sparkle_01: require("../assets/audio/magic/sparkle_01.mp3"),
  sparkle_02: require("../assets/audio/magic/sparkle_02.mp3"),
};
