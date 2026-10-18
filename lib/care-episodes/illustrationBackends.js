"use strict";
// Runtime production registry. Existing diagnostics are not production adapters.
// Backend IDs and capability evidence stay outside teaching/story/archive data.
const inventory=[
 {id:'local_sd15_openvino',usable:false,evidence:'data/local-visual-runtime/qualification_summary_v3.json',blocker:'Package load/compile qualification failed; no production reference-conditioning qualification.'},
 {id:'local_sd15_xpu_reference',usable:false,evidence:'data/local-visual-runtime/identity-lora/reference_identity_strategy_decision_v1.json',blocker:'Reference-conditioned execution was memory blocked; diagnostic pixels do not establish approved Yimma identity fidelity.'},
 {id:'existing_scene_compositor',usable:false,evidence:'lib/lesson-production/sceneCompositor.js',blocker:'Composites flat SVG anatomy; does not meet approved character/style requirements and must not substitute for instructional artwork.'},
 {id:'external_image_providers',usable:false,evidence:'Current user authorization',blocker:'No paid generation is authorized. Credentials alone are not execution authorization.'}
];
function getIllustrationBackendStatus(){return {selected:null,available:false,inventory:JSON.parse(JSON.stringify(inventory))};}
function getAuthorizedIllustrationAdapters(){return [];}
module.exports={getIllustrationBackendStatus,getAuthorizedIllustrationAdapters};
