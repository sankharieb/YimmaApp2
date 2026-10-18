import {useEffect,useState} from 'react';
import {Image,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import {useLocalSearchParams,useRouter} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import {localCareEpisodes,syntheticCareEpisodes} from '../../domain/careEpisodeStore';
import {localIllustratedEpisodes,syntheticIllustratedEpisodes} from '../../domain/illustratedEpisodeStore';
import {localCareArchive,syntheticCareArchive} from '../../domain/careEpisodeArchive';
import {CareEpisodePlayer} from '../../components/caregiver/CareEpisodePlayer';
import {toPlaybackScenes,type CareEpisode,type CareProfile,type CareState,type CareReport} from '../../lib/care-episodes/careEpisodeLoop';
import {normalizeAnswers,canApproveGeneral,runIllustrationJobs,type TeachingAnswers,type GeneralEpisode} from '../../lib/care-episodes/generalEpisodeProduction';
import {sceneImageSource} from '../../lib/care-episodes/careEpisodeMedia';
import {getAuthorizedIllustrationAdapters} from '../../lib/care-episodes/illustrationBackends';

export default function IllustratedEpisodes(){
 const params=useLocalSearchParams<{learner?:string;synthetic?:string;goal?:string}>();const router=useRouter();const insets=useSafeAreaInsets();
 const synthetic=params.synthetic==='1';const source=synthetic?syntheticCareEpisodes:localCareEpisodes;
 const store=synthetic?syntheticIllustratedEpisodes:localIllustratedEpisodes;const archive=synthetic?syntheticCareArchive:localCareArchive;
 const [profile,setProfile]=useState<CareProfile|null>(null),[state,setState]=useState<CareState|null>(null),[goal,setGoal]=useState(params.goal||'');
 const [version,setVersion]=useState<CareEpisode|null>(null),[answers,setAnswers]=useState<TeachingAnswers>(normalizeAnswers());
 const [playing,setPlaying]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[production,setProduction]=useState<any[]>([]);
 const [picked,setPicked]=useState<{sceneId:string;data:string}|null>(null),[coverage,setCoverage]=useState('');
 const [report,setReport]=useState({context:'',note:'',support:'',independentAction:''});
 const [discomfort,setDiscomfort]=useState<boolean|null>(null);
 useEffect(()=>{let active=true;setVersion(null);setAnswers(normalizeAnswers());setProduction([]);setPicked(null);setGoal(params.goal||'');void Promise.all([source.read(),store.read()]).then(([a,b])=>{if(active){setProfile(a.learners[params.learner||'']||null);setState(b);}}).catch(e=>{if(active)setError(String(e.message));});return()=>{active=false;};},[source,store,params.learner,params.goal]);
 const open=(v:CareEpisode)=>{setVersion(v);setAnswers(normalizeAnswers(v.teachingPlan?.answers));setProduction([]);setPicked(null);};
 const run=async(work:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError('');try{await work();setState(await store.read());}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const button=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled||busy} onPress={action} style={{backgroundColor:'#376283',padding:15,borderRadius:12,marginVertical:7,opacity:(disabled||busy)?0.45:1}}><Text style={{color:'white',fontSize:17}}>{label}</Text></Pressable>;
 const line=(value:string)=> <Text style={{color:'white',fontSize:16,lineHeight:24,marginVertical:6}}>{value}</Text>;
 const field=(label:string,value:string,change:(v:string)=>void)=><View>{line(label)}<TextInput accessibilityLabel={label} value={value} onChangeText={change} multiline style={{backgroundColor:'white',borderRadius:8,padding:12,fontSize:16,marginBottom:10}}/></View>;
 const approved=!!version&&state?.goals.find(g=>g.id===version.goalId)?.approvedVersionId===version.id;
 if(playing&&version)return <CareEpisodePlayer episode={version} playbackContext="caregiver_preview" startPaused onComplete={()=>{}} onExit={()=>setPlaying(false)}/>;
 const update=<K extends keyof TeachingAnswers>(key:K,value:TeachingAnswers[K])=>setAnswers(a=>({...a,[key]:value,routineConfirmed:false}));
 const arr=(key:'benefits'|'tools'|'prerequisites',label:string)=>field(label,answers[key].join('\n'),v=>update(key,v.split('\n')));
 return <ScrollView style={{flex:1,backgroundColor:'#142c46'}} contentContainerStyle={{padding:20,paddingTop:insets.top+20,paddingBottom:insets.bottom+30}} keyboardShouldPersistTaps="handled">
  <Text style={{color:'white',fontSize:27}}>Illustrated teaching episodes</Text>
  {line(synthetic?'Synthetic review workspace — separate from real records.':'Selected learner workspace — new drafts do not enter My stories.')}
  {error?line('Unable to continue: '+error):null}
  {!profile?line('Select a learner in Personalized care episodes first.'):line('Selected: '+profile.name)}
  {button('Back to care preferences',()=>router.back())}
  {!version?<>
   {field('Caregiver goal',goal,setGoal)}
   {button('Create teaching draft',()=>void run(async()=>{if(!profile)throw Error('Select a learner first.');await store.saveProfile(profile);open(await store.assignProduction(profile.id,goal));}),!profile||!goal.trim())}
   {line('The app composes the story and scene briefs from confirmed teaching facts. Unknown routines remain questions. New instructional artwork still needs a usable production backend or reviewed local pictures.')}
   {state?.versions.filter(v=>v.learnerId===profile?.id&&state.goals.find(g=>g.id===v.goalId)?.latestVersionId===v.id).map(v=><View key={v.id}>{button(`Open v${v.version}: ${v.originalGoal}`,()=>open(v))}</View>)}
  </>:<>
   {button('Back to saved drafts',()=>setVersion(null))}
   {line(`Version ${version.version} · ${version.originalGoal}`)}
   {line(`Fictional friend: ${version.fictionalFriend?.name}. Their actions are story demonstrations, never learner observations.`)}
   {line(`Participation: ${version.participationMode}. Learner handedness: ${version.teachingPlan?.handedness}.`)}
   {version.teachingPlan?.unknowns.map((u:string)=>line(u))}
   {version.teachingPlan?.questions.map((q:any)=><View key={q.key}>{line(q.question)}</View>)}
   {line(version.teachingPlan?.knowledgeReview?'Reviewed skill knowledge reused by the engine. Confirm personal circumstances and applicability; this is not unrestricted automatic knowledge creation.':'Confirm the teaching facts — the app writes the scene dialogue and illustration briefs.')}
   {version.teachingPlan?.personalConfirmations?.map((q:any)=><View key={q.key}>{field(q.question,answers.skillContext[q.key]||'',value=>update('skillContext',{...answers.skillContext,[q.key]:value}))}</View>)}
   {field('Practical purpose',answers.purpose,v=>update('purpose',v))}
   {arr('benefits','Everyday benefits (one per line)')}
   {field('Friend’s concern, without shame',answers.concern,v=>update('concern',v))}
   {arr('tools','Required tools (one per line; “none” is allowed)')}
   {arr('prerequisites','Prerequisites (one per line; “none” is allowed)')}
   {field('Permitted help and permission before assistance',answers.assistance,v=>update('assistance',v))}
   {button(`Uses hands: ${answers.usesHands===null?'unknown':answers.usesHands?'yes':'no'} — choose yes`,()=>update('usesHands',true))}
   {button('This routine does not use hands',()=>update('usesHands',false))}
   {answers.usesHands?(['right','left','either'] as const).map(hand=>button(`Demonstration hand: ${hand}${answers.demonstrationHand===hand?' · selected':''}`,()=>update('demonstrationHand',hand))):null}
   {line('Demonstration hand belongs to the fictional friend; it does not fill an unknown learner preference.')}
   {answers.steps.map((step,i)=><View key={i} style={{borderWidth:1,borderColor:'#6485a6',padding:10,marginVertical:10}}>
    {line(`Routine step ${i+1}`)}
    {(['before','action','why','after'] as const).map(key=>field(`Step ${i+1}: ${key}`,step[key],v=>update('steps',answers.steps.map((s,n)=>n===i?{...s,[key]:v}:s))))}
    {button(`Remove step ${i+1}`,()=>update('steps',answers.steps.filter((_,n)=>n!==i)))}
   </View>)}
   {button('Add visible routine step',()=>update('steps',[...answers.steps,{before:'',action:'',why:'',after:''}]))}
   {answers.difficulties.map((difficulty,i)=><View key={i} style={{borderWidth:1,borderColor:'#6485a6',padding:10,marginVertical:10}}>
    {(['condition','stop','help','break'] as const).map(key=>field(`Difficulty ${i+1}: ${key}`,difficulty[key],v=>update('difficulties',answers.difficulties.map((d,n)=>n===i?{...d,[key]:v}:d))))}
    {button(`Remove difficulty ${i+1}`,()=>update('difficulties',answers.difficulties.filter((_,n)=>n!==i)))}
   </View>)}
   {button('Add difficulty, stopping and help',()=>update('difficulties',[...answers.difficulties,{condition:'',stop:'',help:'',break:''}]))}
   {field('Visible result connected to the benefit',answers.result,v=>update('result',v))}
   {button(answers.routineConfirmed?'Routine confirmed for this learner and goal':'Confirm routine for this learner and goal',()=>setAnswers({...answers,routineConfirmed:!answers.routineConfirmed}))}
   {button('Compose new content version from these facts',()=>void run(async()=>{if(profile)await store.saveProfile(profile);open(await store.confirmTeachingPlan(version.goalId,answers));}))}
   {line(`Release blockers: ${version.releaseBlockers?.join(' • ')||'None; review the exact version before approval.'}`)}
   {button('Check missing illustration production',()=>void run(async()=>setProduction(await runIllustrationJobs(version as GeneralEpisode,getAuthorizedIllustrationAdapters()))),!!version.teachingPlan?.questions.length)}
   {production.map((p:any)=><View key={p.jobId}>{line(`${p.jobId}: ${p.status} — ${p.reason||p.code}`)}</View>)}
   {line('Exact scene and artwork review')}
   {version.scenes.map((scene,i)=>{const media=toPlaybackScenes(version)[i];const image=sceneImageSource(media);return <View key={scene.sceneId} style={{backgroundColor:'#203f62',padding:12,marginVertical:10,borderRadius:12}}>
    {line(`${i+1}. ${scene.title}`)}{image?<Image source={image} resizeMode="contain" style={{height:220,width:'100%'}}/>:line('Required illustration missing — this scene is not produced.')}
    {line(scene.dialogue)}{line(`Quiet observation: ${scene.processingPauseMs/1000} seconds`)}
    {line(scene.demonstrationDirection)}
    {!scene.requiredMediaComplete?button('Choose local PNG for '+scene.sceneId,()=>void run(async()=>{
     const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],base64:true,quality:1});if(result.canceled)return;
     const asset=result.assets[0];if(asset.mimeType!=='image/png'||!asset.base64)throw Error('Choose a PNG illustration; no paid generation or image conversion is performed.');
     setPicked({sceneId:scene.sceneId,data:asset.base64});setCoverage('');
    })):null}
   </View>})}
   {picked?<View>{line('Review this exact picture against the scene brief. It is not bound yet.')}<Image source={{uri:'data:image/png;base64,'+picked.data}} resizeMode="contain" style={{height:330,width:'100%'}}/>
    {field('Explain how it shows the required action and matches the approved style',coverage,setCoverage)}
    {button('Confirm picture and bind as a new unapproved version',()=>void run(async()=>{open(await store.bindProductionIllustration(version.id,picked.sceneId,{data:picked.data,encoding:'base64',format:'png',source:'caregiver_selected_local_png'},{confirmed:true,reviewedBy:'caregiver',reviewedAt:new Date().toISOString(),coverage}));}),!coverage.trim())}
    {button('Cancel picture',()=>setPicked(null))}
   </View>:null}
   {button('Preview draft with narration (caregiver only)',()=>setPlaying(true),!!version.teachingPlan?.questions.length)}
   {button('Approve exact content and media version',()=>void run(async()=>{await store.approve(version.id);}),approved||!canApproveGeneral(version))}
   {button('Release approved episode to My stories',()=>void run(async()=>{
    const exact=await store.approvedVersion(version.id);const current=await store.read();const approval=current.approvals.find(a=>a.versionId===exact.id);
    await archive.release({episode:exact,approval,scenes:toPlaybackScenes(exact),learnerId:exact.learnerId,confirmed:true});
    router.replace({pathname:'/my-stories',params:synthetic?{synthetic:'1',learner:exact.learnerId}:{}} as any);
   }),!approved)}
   {line('Caregiver observations — playback completion never establishes physical performance or mastery.')}
   {(['context','note','support','independentAction'] as const).map(key=>field(`Observation: ${key}`,report[key],v=>setReport({...report,[key]:v})))}
   {button(`Discomfort: ${discomfort===null?'not reported':String(discomfort)} — report yes`,()=>setDiscomfort(true))}
   {button('Report no discomfort for this encounter',()=>setDiscomfort(false))}
   {button('Leave discomfort unknown',()=>setDiscomfort(null))}
   {state?.experiences.filter(e=>e.versionId===version.id).map(exp=><View key={exp.id}>
    {line(`Playback ${exp.startedAt}: ${exp.completedAt?'completed':'completion not recorded'}; report ${exp.reportStatus}.`)}
    {button('Save caregiver report for '+exp.startedAt,()=>void run(async()=>{
     await store.observe(exp.id,{...report,watchedOnly:null,watched:null,attempted:null,imitated:null,breakTaken:null,discomfort} as CareReport);
     setReport({context:'',note:'',support:'',independentAction:''});setDiscomfort(null);
    }),exp.reportStatus==='reported'||!report.context.trim())}
   </View>)}
   {state?.observations.filter(o=>o.learnerId===version.learnerId&&o.skillId===version.skillId).map(o=><View key={o.id}>{line(`${o.timestamp} · ${o.source} · ${o.context}: ${o.note} Support: ${o.support||'not reported'}. Independent action: ${o.independentAction||'not reported'}. Discomfort: ${o.discomfort===null?'unknown':String(o.discomfort)}.`)}</View>)}
   {button('Compose next draft using dated observations',()=>void run(async()=>open(await store.revise(version.goalId))))}
  </>}
 </ScrollView>;
}
