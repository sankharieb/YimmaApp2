"use strict";
const assert=require('assert/strict'),fs=require('fs'),path=require('path');
const {pose,config,math}=require('../../data/media-production/local-controlled-brushing-v1/scene');
const base=pose(0);let reachedClear=false;
for(let i=0;i<=336;i++){
 const t=i/24,s=pose(t);assert(s.arm.reachValid);assert.deepEqual(s.hairRoot,base.hairRoot);assert.deepEqual(s.hairEnd,base.hairEnd);assert.deepEqual(s.support,base.support);
 const dist=(a,b)=>math.len(math.sub(a,b));assert(Math.abs(dist(s.arm.shoulder,s.arm.elbow)-config.upperArmLength)<1e-8);assert(Math.abs(dist(s.arm.elbow,s.arm.wrist)-config.forearmLength)<1e-8);
 const original=id=>base.items.find(x=>x.id===id);
 for(const o of s.items.filter(o=>/fixed_strand|helper_|temple_attachment/.test(o.id)))assert.deepEqual(o,original(o.id));
 const tip=s.items.find(o=>o.id==='pin_tip_0_1');
 if(t>=1&&t<=4){let closest=Infinity;for(const strand of s.items.filter(o=>o.id.startsWith('fixed_strand'))){const v=math.sub(strand.b,strand.a),u=Math.max(0,Math.min(1,math.dot(math.sub(tip.p,strand.a),v)/math.dot(v,v))),q=math.add(strand.a,math.mul(v,u));closest=Math.min(closest,dist(tip.p,q)-tip.s[0]-strand.r);}assert(closest<=1e-6,'Proxy top pin loses geometric overlap at '+t);}
 const handle=s.items.find(o=>o.id==='brush_handle'),palm=s.items.find(o=>o.id==='child_palm');const startHandle=original('brush_handle'),startPalm=original('child_palm');for(let k=0;k<3;k++)assert(Math.abs((palm.p[k]-handle.a[k])-(startPalm.p[k]-startHandle.a[k]))<1e-8);
 if(t>=5){assert.deepEqual(s.items,pose(5).items);reachedClear=true;assert(s.contact[0]-config.hairEnd[0]>.2);assert(config.hairEnd[1]-s.contact[1]>.2);}
}
assert(reachedClear);const dir=path.resolve(__dirname,'../../data/media-production/local-controlled-brushing-v1');const gltf=JSON.parse(fs.readFileSync(path.join(dir,'controlled-proxy.gltf')));assert.equal(gltf.asset.version,'2.0');assert.equal(gltf.extras.productionCharacterRigs,false);const bytes=Buffer.from(gltf.buffers[0].uri.split(',')[1],'base64');assert.equal(bytes.length,gltf.buffers[0].byteLength);
for(const view of gltf.bufferViews)assert(view.byteOffset+view.byteLength<=bytes.length);
for(const channel of gltf.animations[0].channels){assert(!/helper_|fixed_strand|temple_attachment/.test(gltf.nodes[channel.target.node].name));}
console.log('PASS: all sampled arm lengths/connections, fixed support/hair, top pin geometric overlap to ends, rigid grip/tool relation, full quiet hold, released gap, and editable glTF structural bounds. Proxy geometry only, not physical contact or production visual approval.');
