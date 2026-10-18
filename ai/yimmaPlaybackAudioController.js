"use strict";

const DEFAULT_AUDIO_CONFIG = Object.freeze({
  musicVolume: 0.09,
  duckedMusicVolume: 0.045,
  fadeInMs: 600,
  duckMs: 180,
  restoreMs: 320,
  fadeOutMs: 400,
});

function createYimmaPlaybackAudioController(options = {}) {
  const bus = options.bus || {};
  const musicSource = options.musicSource ?? null;
  const config = { ...DEFAULT_AUDIO_CONFIG, ...(options.config || {}) };
  let active = false;
  let disposed = false;
  let operationId = 0;

  async function safely(name, ...args) {
    try {
      if (typeof bus[name] === "function") await bus[name](...args);
    } catch {}
  }

  async function start() {
    if (disposed || musicSource == null) return false;
    const current = ++operationId;
    active = true;
    await safely("playMusic", musicSource, 0, true);
    if (disposed || current !== operationId || !active) return false;
    void safely("fadeMusicTo", config.musicVolume, config.fadeInMs);
    return true;
  }

  function beforeNarration() {
    if (!active || disposed) return;
    void safely("fadeMusicTo", config.duckedMusicVolume, config.duckMs);
  }

  function afterNarration() {
    if (!active || disposed) return;
    void safely("fadeMusicTo", config.musicVolume, config.restoreMs);
  }

  async function pause() {
    operationId += 1;
    active = false;
    await safely("stopMusic");
  }

  async function stop() {
    const current = ++operationId;
    const wasActive = active;
    active = false;
    if (wasActive) await safely("fadeMusicTo", 0, config.fadeOutMs);
    if (disposed || current !== operationId) return;
    await safely("unloadMusic");
  }

  async function dispose() {
    if (disposed) return;
    await stop();
    disposed = true;
  }

  return { start, beforeNarration, afterNarration, pause, stop, dispose };
}

module.exports = { DEFAULT_AUDIO_CONFIG, createYimmaPlaybackAudioController };
