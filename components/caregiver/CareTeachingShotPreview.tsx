import { useEffect, useRef, useState } from "react";
import { AppState, Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";
import { createDeviceYimmaNarrationController } from "../../ai/yimmaVoice";
import { createTeachingShotTimeline } from "../../lib/care-episodes/teachingShotTimeline";

// Caregiver-only candidate preview. Never registered as a released child episode.
// A supplied clip must already have been decoded and reviewed against the shot markers.
export function CareTeachingShotPreview({frame,clip,onExit}:{frame:ImageSourcePropType;clip?:{uri:string;technicalValidation:"PASS";motionReview:"reviewed_for_caregiver_preview";cueAt:number;quietMs:number};onExit:()=>void}) {
 const [state,setState]=useState({phase:"paused",caption:"",error:null as string|null});
 const driver=useRef<ReturnType<typeof createTeachingShotTimeline>|null>(null);
 const player=useVideoPlayer(clip?.uri||null,p=>{p.muted=true;p.loop=false;p.timeUpdateEventInterval=0.05;});
 useEffect(()=>{
  if(!clip)return;
  const timeline=createTeachingShotTimeline({video:{play:()=>player.play(),pause:()=>player.pause(),seek:seconds=>{player.currentTime=seconds;}},speech:createDeviceYimmaNarrationController(),onState:setState,cueAt:clip.cueAt,quietMs:clip.quietMs});
  driver.current=timeline;
  const tick=player.addListener("timeUpdate",e=>{void timeline.timeUpdate(e.currentTime);});
  const end=player.addListener("playToEnd",()=>timeline.ended());
  const error=player.addListener("statusChange",e=>{if(e.status==="error")timeline.fail("VIDEO_LOAD_FAILED");});
  const app=AppState.addEventListener("change",s=>{if(s!=="active")timeline.pause();});
  return()=>{tick.remove();end.remove();error.remove();app.remove();timeline.dispose();driver.current=null;};
 },[clip,player]);
 const parked=state.phase==="paused"||state.phase==="permission"||state.phase==="error";
 const button=(label:string,action:()=>void)=><Pressable accessibilityRole="button" onPress={action} style={styles.button}><Text style={styles.buttonText}>{label}</Text></Pressable>;
 return <View style={styles.screen}>
  <Text style={styles.notice}>Caregiver production review · unapproved · watching only</Text>
  <View style={styles.stage}>
   {clip?<VideoView player={player} nativeControls={false} contentFit="contain" surfaceType="textureView" style={StyleSheet.absoluteFillObject}/>:null}
   {!clip||parked?<Image source={frame} resizeMode="contain" style={StyleSheet.absoluteFillObject}/>:null}
  </View>
  <Text style={styles.notice}>{!clip?"Motion unavailable. This is a starting frame, not a brushing demonstration.":state.error||state.caption||(state.phase==="quiet"?"Quiet observation":state.phase==="complete"?"Review finished":"")}</Text>
  {clip?<View style={styles.row}>{button(parked?"Play shot from beginning":"Pause shot",()=>{parked?void driver.current?.play():driver.current?.pause();})}{button("Replay shot",()=>{void driver.current?.replay();})}</View>:null}
  {button("Return to caregiver",()=>{driver.current?.pause();onExit();})}
 </View>;
}
const styles=StyleSheet.create({screen:{flex:1,backgroundColor:"#203F62",padding:16,gap:12},stage:{flex:1},notice:{color:"white",fontSize:16,textAlign:"center"},row:{flexDirection:"row",gap:12},button:{flexGrow:1,padding:14,borderRadius:12,backgroundColor:"#10243B"},buttonText:{color:"white",textAlign:"center",fontSize:16}});
