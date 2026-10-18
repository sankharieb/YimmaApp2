"use strict";
const moonGarden = require("../../data/care-episodes/moon-garden-media.json");
function isMoonGarden(episode) {
  // Legacy approved versions predate storyKey. Do not rewrite their snapshots.
  return episode.storyKey === "space" || episode.title === "Yimma’s moon-garden delivery";
}
function sceneMediaOutput(episode, scene, catalog = moonGarden) {
  const base = { sceneId: scene.sceneId, sceneOrder: scene.order, sceneIndex: scene.order - 1,
    providerExecutionResultId: episode.id || "local-care-draft", containsMascotReference: false,
    uri: null, data: null, encoding: null, format: null, mediaType: null };
  if(episode.productionKind==='general_illustrated_v1'){
    const asset=episode.mediaBindings?.[scene.sceneId] || (scene.mediaAssetId?catalog.assets[scene.mediaAssetId]:null);
    const reviewed=asset?.review?.reviewedBy&&asset?.review?.reviewedAt;
    const ready=!!(scene.requiredMediaComplete&&reviewed&&asset?.encoding==='base64'&&asset?.format==='png'&&/^iVBORw0KGgo/.test(asset.data||''));
    return {...base,status:ready?'ready_storyboard':'unresolved',kind:'scene_storyboard',data:ready?asset.data:null,encoding:ready?'base64':null,format:ready?'png':null,mediaType:ready?'image/png':null,
      unresolvedReason:ready?null:'Required scene illustration has not been produced and reviewed.',provenance:{source:episode.mediaBindings?.[scene.sceneId]?'reviewed_local_production_media':'approved_relevant_reuse',review:asset?.review||null,representsMotion:false,requiredMediaComplete:ready}};
  }
  if (!isMoonGarden(episode) && !episode.authoredContentId) return { ...base, status: "reference_only", kind: "legacy_reference_only", media: scene.media,
    provenance: { source: "existing_reference_still", representsSceneAction: false } };
  const assetId = scene.mediaAssetId || catalog.bindings[scene.sceneId];
  const asset = catalog.assets[assetId];
  const reviewed = asset?.status === "reviewed_storyboard" && asset.review?.reviewedBy && asset.review?.reviewedAt;
  const supported = ["png", "jpg", "jpeg", "webp"].includes(asset?.format);
  // URI must be device-resolvable, never a Windows authoring path. Inline images
  // use the same data/encoding/format contract as ProductionLessonCreator.
  const uri = typeof asset?.uri === "string" && /^(file:\/\/|content:\/\/|https:\/\/)/.test(asset.uri) ? asset.uri : null;
  const data = asset?.encoding === "base64" && typeof asset.data === "string" && asset.data.length ? asset.data : null;
  const ready = Boolean(reviewed && supported && (uri || data));
  return { ...base, assetId: assetId || null, status: ready ? "ready_storyboard" : "unresolved",
    kind: "scene_storyboard", format: ready ? asset.format : null, mediaType: ready ? `image/${asset.format === "jpg" ? "jpeg" : asset.format}` : null,
    uri: ready ? uri : null, data: ready ? data : null, encoding: ready && data ? "base64" : null,
    unresolvedReason: ready ? null : !asset ? "No scene asset binding." : !supported ? "Temporal media is not supported by this image player." : "Scene artwork is missing or has not been reviewed.",
    provenance: { source: "scene_asset_catalog", review: asset?.review || null, representsMotion: false, ...(episode.authoredContentId ? { coverage: scene.mediaCoverage || null, requiredMediaComplete: scene.requiredMediaComplete ?? null } : {}) },
  };
}
function sceneImageSource(output) {
  if (output?.status !== "ready_storyboard") return null;
  if (output.encoding === "base64" && output.data) return { uri: `data:${output.mediaType};base64,${output.data}` };
  return output.uri ? { uri: output.uri } : null;
}
module.exports = { sceneMediaOutput, sceneImageSource, isMoonGarden, moonGarden };
