import {useEffect, useMemo, useState} from "react";
import {DevSettings, Image, Pressable, ScrollView, StyleSheet, Text, View} from "react-native";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {useLocalSearchParams} from "expo-router";
import {cacheDirectory, readAsStringAsync, writeAsStringAsync, deleteAsync} from "expo-file-system/legacy";
import {CareEpisodePlayer} from "../../components/caregiver/CareEpisodePlayer";
import {createIllustratedBrushReview} from "../../lib/care-episodes/illustratedBrushReview";
import {createApprovedBrushPanelsReview} from "../../lib/care-episodes/approvedBrushPanelsReview";

// Ephemeral synthetic review. Never approves, releases, observes or writes a learner store.
export default function IllustratedBrushReview(){
 const params=useLocalSearchParams<{ready?:string;profile?:string;panels?:string}>();
 const [panels,setPanels]=useState(params.panels==='1');
 const inset=useSafeAreaInsets();const [selected,setSelected]=useState(params.profile==='A'?0:1),[playing,setPlaying]=useState(params.ready==='1'),[shelf,setShelf]=useState(false);
 const [recoveryChecked,setRecoveryChecked]=useState(false);
 const recoveryFile=cacheDirectory+'illustrated-brush-voice-recovery.json';
 useEffect(()=>{let active=true;void (async()=>{try{const state=JSON.parse(await readAsStringAsync(recoveryFile));if(state.version===1&&['A','B'].includes(state.profile)){await deleteAsync(recoveryFile,{idempotent:true});if(active){setSelected(state.profile==='A'?0:1);setPanels(state.panels===true);setPlaying(true);}}}catch{}finally{if(active)setRecoveryChecked(true);}})();return()=>{active=false;};},[recoveryFile]);
 useEffect(()=>{if(params.profile==='A'||params.profile==='B')setSelected(params.profile==='A'?0:1);},[params.profile]);
 useEffect(()=>{setPanels(params.panels==='1');},[params.panels]);
 const review=useMemo(()=>panels?createApprovedBrushPanelsReview(selected):createIllustratedBrushReview(selected),[selected,panels]);
 const gallery=panels?(review as ReturnType<typeof createApprovedBrushPanelsReview>).gallery:[];
 const button=(label:string,action:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={action} style={s.button}><Text style={s.buttonText}>{label}</Text></Pressable>;
 const restartVoice=__DEV__ ? ()=>{void writeAsStringAsync(recoveryFile,JSON.stringify({version:1,profile:selected?'B':'A',panels})).then(()=>DevSettings.reload());} : undefined;
 if(!recoveryChecked)return <View style={s.screen}><Text style={s.title}>Preparing story…</Text></View>;
 if(playing)return <CareEpisodePlayer episode={review.episode} illustrationFrames={review.illustrationFrames} startPaused playbackContext="child" onReloadVoice={restartVoice} onComplete={()=>console.log('[YIMMA illustrated review] completed',review.episode.id)} onExit={()=>{setPlaying(false);setShelf(true);}}/>;
 if(shelf)return <View style={[s.screen,{paddingTop:inset.top+20,paddingBottom:inset.bottom+20}]}><Text style={s.title}>My stories</Text><Image source={review.illustrationFrames.expanded_01[0]} resizeMode="contain" style={{width:'100%',height:240}}/><Text style={s.title}>{review.episode.title}</Text>{button('Watch story',()=>setPlaying(true))}{button('Return to review notes',()=>setShelf(false))}</View>;
 return <ScrollView style={s.screen} contentContainerStyle={{padding:20,paddingTop:inset.top+20,paddingBottom:inset.bottom+30}}>
  <Text style={s.title}>Expanded Brush Hair — {panels?'approved-panel integration, unapproved v4':'illustrated review v3'}</Text>
  <Text style={s.note}>Twelve scenes. Existing warm Yimma voice. Static illustrations, narration-aligned close-ups and quiet intervals. This synthetic review is unapproved and saves no learner observations or release approvals.</Text>
  {button('Select A — Alex, watching only',()=>setSelected(0))}{button('Select B — Sam, optional participation',()=>setSelected(1))}
  <Text style={s.title}>{review.episode.title}</Text><Text style={s.note}>Selected: {selected?'B — optional participation, no response required':'A — watching only'}. Names come from synthetic fixture facts; the friend is not a learner likeness.</Text>
  {button('Open illustrated story',()=>setPlaying(true))}
  <Text style={s.title}>Illustration coverage and remaining gaps</Text>
  {review.episode.scenes.map((scene,i)=><View key={scene.sceneId} style={s.card}><Text style={s.title}>{i+1}. {scene.title}</Text><Image source={review.illustrationFrames[scene.sceneId][0]} resizeMode="contain" style={{width:'100%',height:190}}/><Text style={s.note}>{review.gaps[i]}</Text><Text style={s.note}>{scene.dialogue}</Text></View>)}
  {panels?<><Text style={s.title}>Imported artwork review — includes withheld result/clearance panels and reuse candidates</Text>{gallery.map(a=><View key={a.id} style={s.card}><Text style={s.title}>{a.id}</Text><Image source={{uri:a.uri}} resizeMode="contain" style={{width:'100%',height:230}}/><Text style={s.note}>{a.status}: {a.scope}</Text></View>)}</>:null}
 </ScrollView>;
}
const s=StyleSheet.create({screen:{flex:1,backgroundColor:'#142c46',paddingHorizontal:16},title:{color:'white',fontSize:22,lineHeight:29,marginVertical:12},note:{color:'#e1ebf6',fontSize:16,lineHeight:24,marginBottom:12},button:{backgroundColor:'#376283',padding:16,borderRadius:14,marginVertical:8},buttonText:{color:'white',fontSize:17,textAlign:'center'},card:{backgroundColor:'#203f62',padding:14,borderRadius:12,marginVertical:12}});
