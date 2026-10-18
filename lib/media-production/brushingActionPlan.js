"use strict";
// Teaching intent, independent of renderer, model, API task or learner name.
function createBrushingActionPlan(){return {
 schemaVersion:1,id:'synthetic-b-brushing-single-stroke-v3',scope:{profileId:'synthetic-expanded-b',synthetic:true},
 composition:{startAsset:{path:'data/care-episodes/brushing-shot-close-review-v3/start-storyboard.png',sha256:'edda250445a0fd7fa1952e65b541772f56e4287c845a04815f1546737605b6b0'},camera:'locked_close_portrait',width:720,height:1280},
 actors:[{id:'friend',designId:'generic_stylized_child_v1',role:'brush_holder',hand:'right'},{id:'helper',designId:'familiar_adult_teal_v3',role:'support',hand:'left'},{id:'yimma',designId:'canonical_yimma',role:'observer_narrator'}],
 tools:[{id:'brush',designId:'object_hair_brush_v2',heldBy:'friend',grip:'closed_handle_grip'}],
 action:{type:'supported_hair_stroke',section:{id:'left_temple_lower_free_section',preserveOriginalLength:true,preserveIdentity:true,supportAboveEnds:true},phases:[{type:'traverse',actor:'friend',tool:'brush',direction:'lower_section_toward_original_free_tips',continuous:true,passes:1,contact:'pins_engaged_until_original_tips_clear'},{type:'clear',actor:'friend',tool:'brush',direction:'past_original_tips_then_outward'},{type:'stop',actor:'friend',tool:'brush'}],support:{actor:'helper',stationary:true,noTraction:true},durationSeconds:5,constraints:['stable_connected_wrist_elbow','stable_grip_and_tool_identity','no_hair_shortening_growth_or_reshaping_for_clearance','no_camera_motion','no_second_pass']},
 routine:{source:'synthetic_caregiver_fixture',confirmed:true,rule:'Support above ends; short gentle passes from lower section toward ends; move higher only after lower section clears.',permission:'Agreement precedes support',resistance:'Stop, clear, ask for help or break'},
 narration:{voiceProfile:'existing_warm_yimma',text:'Near the ends. Gently toward the ends.',placement:'before_action',gate:'speech_completion',silentReadyHoldSeconds:1,silentFinalHoldSeconds:8,finalHoldSource:'actual_reviewed_video_final_frame',participation:'watching_only'},
 personalization:{namingPolicy:'selected_profile_confirmed_friend_naming',affects:'dialogue_only',appearanceSource:'established_designs',performanceClaims:false},
 review:{startingFrameSuitableForBoundedTest:true,paidExecutionAuthorized:false,motionApproved:false,childReleaseApproved:false,required:['brush_travel','continuous_contact','original_hair_continuity','stationary_support','clean_release']},
 rendererReadiness:{rigsAvailable:false,physicalCalibrationAvailable:false,requiredForControlled3D:['character_rigs','brush_collision_geometry','hair_section_geometry','support_and_grip_constraints','calibrated_path_and_timing'],note:'Semantic action contract for future renderer; PNG references do not supply meshes, rigs or measured trajectories.'}
};}
module.exports={createBrushingActionPlan};
