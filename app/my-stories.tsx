import { useEffect, useState } from "react";
import { BackHandler, Image, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { loadSelectedSharedChildProfile } from "../domain/childProfileSpine";
import { localCareArchive, syntheticCareArchive } from "../domain/careEpisodeArchive";
import { CareEpisodePlayer } from "../components/caregiver/CareEpisodePlayer";
import { sceneImageSource } from "../lib/care-episodes/careEpisodeMedia";
import { localIllustratedEpisodes,syntheticIllustratedEpisodes } from '../domain/illustratedEpisodeStore';
export default function MyStories() {
  const router = useRouter(); const params = useLocalSearchParams<{ synthetic?: string; learner?: string }>(); const insets = useSafeAreaInsets();
  const synthetic = __DEV__ && params.synthetic === "1";
  const store = synthetic ? syntheticCareArchive : localCareArchive;
  const [stories, setStories] = useState<any[]>([]); const [playing, setPlaying] = useState<any>(null); const [error, setError] = useState(""); const [ready, setReady] = useState(false);
  const [experienceId,setExperienceId]=useState<string|null>(null);
  const productionStore=synthetic?syntheticIllustratedEpisodes:localIllustratedEpisodes;
  async function watch(story:any){
    setExperienceId(null);
    if(story.episode.productionKind==='general_illustrated_v1'){
      try{const exp=await productionStore.startArchivedExperience(story);setExperienceId(exp.id);}catch(e){console.warn('Playback telemetry unavailable',String(e));}
    }
    setPlaying(story);
  }
  useEffect(() => {
    let active = true;
    setPlaying(null); setStories([]); setReady(false);
    void (async () => {
      const learner = synthetic ? params.learner : (await loadSelectedSharedChildProfile())?.id;
      const entries = learner ? await store.list(learner) : [];
      const loaded = await Promise.all(entries.map((e: any) => store.get(learner, e.id)));
      if (active) { setStories(loaded); setReady(true); }
    })().catch(e => { if (active) { setError(String(e.message)); setReady(true); } });
    return () => { active = false; };
  }, [store, synthetic, params.learner]);
  useEffect(() => { const listener = BackHandler.addEventListener("hardwareBackPress", () => { setPlaying(null); return true; }); return () => listener.remove(); }, []);
  if (playing) return <CareEpisodePlayer episode={playing.episode} playbackContext="child" archivedScenes={playing.scenes} archivedPortrait={playing.release.portraitOpening} onComplete={() => {if(experienceId)void productionStore.completeExperience(experienceId).catch(e=>console.warn('Playback completion telemetry unavailable',String(e)));}} onExit={() => setPlaying(null)} />;
  return <ScrollView style={{ flex: 1, backgroundColor: "#203F62" }} contentContainerStyle={{ padding: 22, paddingTop: insets.top + 22, paddingBottom: insets.bottom + 22, gap: 18 }}>
    <Text style={{ color: "white", fontSize: 30, fontWeight: "700" }}>My stories</Text>
    {error ? <Text accessibilityRole="alert" style={{ color: "white" }}>{error}</Text> : null}
    {!ready ? <Text style={{ color: "white" }}>Opening your stories…</Text> : !stories.length ? <Text style={{ color: "white" }}>Your stories will be here when they are ready.</Text> : null}
    {stories.map(story => <Pressable key={story.episode.id} accessibilityRole="button" accessibilityLabel={story.episode.title} onPress={() => void watch(story)} style={{ backgroundColor: "#315373", borderRadius: 18, overflow: "hidden" }}>
      <Image source={sceneImageSource(story.scenes[0])!} resizeMode="contain" style={{ width: "100%", height: 220 }} />
      <Text style={{ color: "white", fontSize: 23, padding: 16 }}>{story.episode.title}</Text>
    </Pressable>)}
    <Pressable accessibilityRole="button" onPress={() => router.push("/caregiver/gate")} style={{ padding: 16 }}><Text style={{ color: "white" }}>Caregiver access</Text></Pressable>
  </ScrollView>;
}
