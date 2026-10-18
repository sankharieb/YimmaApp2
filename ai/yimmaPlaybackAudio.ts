import { fadeMusicTo, playMusicAsset, stopMusic, unloadMusic } from "./audioBus";
import { MUSIC_TRACKS } from "./musicRegistry";
import {
  createYimmaPlaybackAudioController,
  type YimmaPlaybackAudioController,
} from "./yimmaPlaybackAudioController";

export function createDeviceYimmaPlaybackAudioController(): YimmaPlaybackAudioController {
  return createYimmaPlaybackAudioController({
    musicSource: MUSIC_TRACKS.calm,
    bus: {
      playMusic: playMusicAsset,
      fadeMusicTo,
      stopMusic,
      unloadMusic,
    },
  });
}
