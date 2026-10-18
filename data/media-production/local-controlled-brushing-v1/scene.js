/* Editable procedural 3D proxy geometry and arm solver. No raster character layers. */
(function(global){
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),len=a=>Math.sqrt(dot(a,a)),norm=a=>mul(a,1/len(a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const skin=[.86,.57,.36],yellow=[.95,.69,.08],teal=[.10,.39,.43],hair=[.20,.095,.045],pink=[.98,.51,.65],blue=[.39,.69,.91];
const config={width:720,height:1280,fps:24,readySeconds:1,strokeSeconds:3,clearSeconds:1,stopSeconds:1,quietSeconds:8,shoulder:[-.68,-.35,.30],upperArmLength:.90,forearmLength:.93,
 hairRoot:[.55,1.27,.49],hairEnd:[.55,.37,.49],support:[.55,1.05,.49],contactStart:[.55,.72,.49],contactLast:[.55,.34,.49],clear:[.83,.12,.49],hairRadius:.035,pinLength:.17,pinRadius:.016};
function ease(t){return t*t*(3-2*t);}
function trajectory(t){let p,phase;if(t<=1){p=config.contactStart;phase='ready';}else if(t<4){p=add(config.contactStart,mul(sub(config.contactLast,config.contactStart),ease((t-1)/3)));phase='stroke';}else if(t<5){p=add(config.contactLast,mul(sub(config.clear,config.contactLast),ease(t-4)));phase='clear';}else{p=config.clear;phase=t<6?'stop':'quiet';}return {p:[...p],phase};}
function solveArm(target){const s=config.shoulder,a=config.upperArmLength,b=config.forearmLength,v=sub(target,s),d=len(v),axis=norm(v),along=(a*a-b*b+d*d)/(2*d),height=Math.sqrt(Math.max(0,a*a-along*along));const bend=norm(cross(axis,[0,0,1]));return {shoulder:s,elbow:add(add(s,mul(axis,along)),mul(bend,-height)),wrist:target,reachValid:d<=a+b&&d>=Math.abs(a-b)};}
function pose(t){const items=[],state=trajectory(t);const ell=(id,p,s,c)=>items.push({id,mesh:'sphere',p,s,c});const link=(id,a,b,r,c)=>items.push({id,mesh:'cylinder',a,b,r,c});
 // Ocean/window and spaceship proxy are modeled volumes, not reference PNG planes.
 ell('ocean_window',[0,.65,-1.1],[2.45,2.35,.12],[.06,.39,.65]);
 for(let i=0;i<9;i++)link('ocean_wave_'+i,[-2.2,-.1+i*.22,-.92],[2.2,-.1+i*.22,-.92],.009,[.18,.60,.77]);
 link('window_left',[-2.25,-1.8,-.80],[-2.25,3,-.80],.15,[.72,.79,.76]);link('window_right',[2.25,-1.8,-.80],[2.25,3,-.80],.15,[.72,.79,.76]);
 ell('child_body',[-.65,-.85,0],[.53,.80,.28],yellow);ell('child_head',[-.60,.90,.12],[.67,.78,.51],skin);
 link('child_neck',[-.65,-.20,.0],[-.60,.27,.10],.17,skin);
 ell('child_hair_cap',[-.60,1.39,.08],[.70,.41,.53],hair);
 for(let i=0;i<6;i++)ell('hair_tuft_'+i,[-1.15+i*.22,1.47+(i%2)*.08,.35],[.23,.20,.18],hair);
 for(const x of [-.85,-.36]){ell('eye_white_'+x,[x,1,.61],[.13,.17,.065],[1,.97,.92]);ell('eye_'+x,[x,1,.676],[.067,.10,.025],[.12,.07,.03]);}
 ell('child_nose',[-.58,.77,.64],[.09,.09,.09],skin);link('smile',[-.74,.57,.59],[-.40,.57,.59],.018,[.36,.13,.07]);
 ell('adult_body',[1.32,-.17,-.30],[.70,1.02,.35],teal);ell('adult_head',[1.21,1.88,-.2],[.53,.67,.47],skin);ell('adult_hair',[1.21,2.35,-.22],[.57,.25,.47],hair);
 link('adult_neck',[1.25,.63,-.30],[1.21,1.34,-.2],.19,skin);
 for(const x of [.99,1.40]){ell('adult_eye_white_'+x,[x,2.0,.21],[.09,.11,.05],[1,.97,.92]);ell('adult_eye_'+x,[x,2,.27],[.04,.065,.025],[.12,.07,.03]);}
 link('adult_smile',[1.02,1.65,.24],[1.37,1.65,.24],.015,[.36,.13,.07]);
 // Fixed hair bundle: same attachment, strand lengths and geometry every frame.
 for(let i=0;i<7;i++){const z=.46+(i%3)*.028,x=.55+(i-3)*.013;link('fixed_strand_'+i,[x,1.27,z],[x,.37,z],.012,hair);}
 link('temple_attachment',[.01,1.48,.36],config.hairRoot,.065,hair);
 // Mature helper support arm and pinch stay exactly stationary.
 const adultShoulder=[1.50,.45,.05],adultElbow=[1.35,.94,.23],palm=[.78,1.08,.56];
 link('helper_upper_arm',adultShoulder,adultElbow,.125,teal);link('helper_forearm',adultElbow,palm,.10,skin);ell('helper_palm',palm,[.13,.11,.065],skin);
 link('helper_index',[.73,1.13,.57],[.54,1.10,.55],.036,skin);link('helper_thumb',[.73,1.02,.56],[.55,1.02,.53],.040,skin);
 for(let i=0;i<3;i++)ell('helper_folded_finger_'+i,[.79+i*.025,1.04-i*.04,.60],[.045,.04,.045],skin);
 // Top pin tip follows intended contact locus. Brush-to-grip assembly is rigid.
 const p=state.p,center=add(p,[config.pinLength,-.075,0]),wrist=add(center,[.01,-.46,.08]),arm=solveArm(wrist);
 link('child_upper_arm',arm.shoulder,arm.elbow,.092,skin);ell('child_elbow',arm.elbow,[.095,.095,.095],skin);link('child_forearm',arm.elbow,wrist,.083,skin);ell('child_wrist',wrist,[.085,.085,.085],skin);
 link('brush_handle',add(center,[0,-.53,0]),add(center,[0,-.16,0]),.049,blue);ell('brush_back',center,[.060,.165,.12],blue);ell('brush_cushion',add(center,[-.042,0,0]),[.035,.148,.11],pink);
 for(let row=0;row<4;row++)for(let col=0;col<3;col++){const pinBase=add(center,[-.043,.075-row*.05,(col-1)*.065]);const tip=add(pinBase,[-config.pinLength+.043,0,0]);link('pin_'+row+'_'+col,pinBase,tip,config.pinRadius,[.72,.58,.85]);ell('pin_tip_'+row+'_'+col,tip,[.021,.021,.021],[.72,.58,.85]);}
 ell('child_palm',add(wrist,[.045,.06,0]),[.095,.125,.065],skin);
 for(let i=0;i<4;i++){const y=wrist[1]+.12-i*.055;link('grip_finger_'+i,[center[0]+.075,y,center[2]+.055],[center[0]-.028,y,center[2]+.063],.031,skin);}
 link('grip_thumb',[center[0]-.055,wrist[1]+.01,center[2]+.04],[center[0]+.01,wrist[1]+.15,center[2]+.08],.040,skin);
 // Pink axolotl proxy: simplified silhouette, six external gill fans.
 ell('yimma_body',[-1.12,-1.45,.23],[.32,.41,.23],pink);ell('yimma_head',[-1.12,-.95,.28],[.43,.32,.27],pink);
 for(const side of [-1,1])for(let i=0;i<3;i++){link('yimma_frill_'+side+'_'+i,[-1.12+side*.32,-.94,.26],[-1.12+side*(.59-i*.045),-.72-i*.18,.26],.065,pink);}
 for(const x of [-1.29,-.95])ell('yimma_eye_'+x,[x,-.91,.535],[.055,.075,.025],[.11,.10,.19]);
 return {items,phase:state.phase,contact:state.p,arm,hairRoot:config.hairRoot,hairEnd:config.hairEnd,support:config.support};
}
const api={config,pose,trajectory,math:{add,sub,mul,dot,len,norm,cross}};if(typeof module!=='undefined')module.exports=api;else global.BrushingScene=api;
})(typeof window!=='undefined'?window:globalThis);
