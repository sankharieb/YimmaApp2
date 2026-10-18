"use strict";
const copy = value => JSON.parse(JSON.stringify(value));
function createCareArchive(storage, namespace) {
  if (!["local", "synthetic"].includes(namespace)) throw Error("Invalid archive namespace");
  const key = `yimma_care_archive_v1:${namespace}`;
  let queue = Promise.resolve();
  const index = async () => JSON.parse(await storage.getItem(key) || "[]");
  async function load(entry) {
    const chunks = [];
    for (let i = 0; i < entry.chunks; i++) {
      const chunk = await storage.getItem(`${key}:${entry.id}:${i}`);
      if (chunk === null) throw Error("Story is unavailable. Ask your caregiver for help.");
      chunks.push(chunk);
    }
    return JSON.parse(chunks.join(""));
  }
  return {
    async list(learnerId) { await queue; return (await index()).filter(e => e.learnerId === learnerId); },
    async get(learnerId, id) { await queue; const entry = (await index()).find(e => e.id === id && e.learnerId === learnerId); if (!entry) throw Error("Story is not in this learner's archive."); return load(entry); },
    release({ episode, approval, scenes, learnerId, confirmed, portraitOpening = false, syntheticIncompletePreview = false }) {
      const work = queue.catch(() => {}).then(async () => {
        if (!confirmed || episode.learnerId !== learnerId || Boolean(episode.profileSnapshot.synthetic) !== (namespace === "synthetic")) throw Error("Explicit release to the matching learner is required.");
        if (!approval || approval.versionId !== episode.id || JSON.stringify(approval.snapshot) !== JSON.stringify(episode)) throw Error("Exact episode approval required.");
        if(episode.productionKind==='general_illustrated_v1'){
          if(!require('./generalEpisodeProduction').canApproveGeneral(episode))throw Error('Unresolved general drafts cannot enter My stories.');
          const pinned=require('./careEpisodeLoop').toPlaybackScenes(episode);
          if(JSON.stringify(pinned)!==JSON.stringify(scenes))throw Error('Release media does not match the exact approved content/media version.');
        }
        const incompleteDemo = namespace === 'synthetic' && syntheticIncompletePreview && episode.authoredContentId === 'brush_hair_moon_garden_expanded_v1';
        if (syntheticIncompletePreview && !incompleteDemo) throw Error('Incomplete preview is restricted to the expanded synthetic demonstration.');
        if (namespace === 'local' && episode.authoredContentId && (episode.releaseBlockers?.length || episode.scenes.some(s => !s.requiredMediaComplete))) throw Error('Expanded content needs resolved routine review and required media before real child release.');
        if (episode.status !== "draft" || !scenes.length || scenes.length !== episode.scenes.length || scenes.some((s, i) => (s.sceneId && s.sceneId !== episode.scenes[i].sceneId) || (s.status !== "ready_storyboard" && !(incompleteDemo && s.status === 'unresolved')) || (s.status === 'ready_storyboard' && (!s.data || s.encoding !== 'base64')))) throw Error("Every scene needs reviewed, pinned artwork before release.");
        const entries = await index();
        const existing = entries.find(e => e.id === episode.id);
        if (existing) return existing;
        const release = { scope: namespace === "synthetic" ? "synthetic_child_experience_demo_only" : "caregiver_released_child_playback", incompleteMediaPreview: Boolean(incompleteDemo), releasedAt: new Date().toISOString(), approvedBy: "caregiver", originalApproval: copy(approval), portraitOpening: namespace === "synthetic" && portraitOpening, portraitApproval: namespace === "synthetic" && portraitOpening ? copy(require("../../data/care-episodes/moon-garden/portrait-opening-approval.json")) : null };
        const payload = JSON.stringify({ episode: copy(episode), scenes: copy(scenes), release });
        const chunks = Math.ceil(payload.length / 400000);
        for (let i = 0; i < chunks; i++) await storage.setItem(`${key}:${episode.id}:${i}`, payload.slice(i * 400000, (i + 1) * 400000));
        const entry = { id: episode.id, learnerId, title: episode.title, chunks, releasedAt: release.releasedAt, scope: release.scope };
        await storage.setItem(key, JSON.stringify([...entries, entry]));
        return entry;
      });
      queue = work.then(() => undefined, () => undefined);
      return work;
    },
  };
}
module.exports = { createCareArchive };
