import * as THREE from 'three';
import {clamp,ease,lerp,smooth,type V3} from './kit';
import type {Character,Pose} from './character';

/**
 * Whole-body sports moves. Each one is a function of "how long since it began" so the swing
 * you see and the moment the server lets the ball go are the same moment.
 * Body space: facing +Z, right hand at -X. `u` is always seconds since the move started.
 */
export const mix3=(a:V3,b:V3,t:number):V3=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const to=(a:V3,b:V3,t:number)=>{a[0]=lerp(a[0],b[0],t);a[1]=lerp(a[1],b[1],t);a[2]=lerp(a[2],b[2],t);};
/** Progress between two moments. */
export const span=(u:number,a:number,b:number)=>clamp((u-a)/(b-a));
/** Up, hold, down. */
export const swell=(u:number,a:number,b:number,c:number,d:number)=>u<b?smooth(span(u,a,b)):1-smooth(span(u,c,d));
/** Where a path of timed points is at `u`. */
export function track(u:number,keys:[number,V3][]):V3{let i=0;while(i<keys.length-1&&u>=keys[i+1][0])i++;if(i>=keys.length-1)return[...keys[keys.length-1][1]];return mix3(keys[i][1],keys[i+1][1],smooth(span(u,keys[i][0],keys[i+1][0])));}

/** Feet, hips and arms for moving in any direction, whichever way the body faces. */
export function gait(p:Pose,phase:number,vx:number,vz:number,arms=true){
 const v=Math.hypot(vx,vz),w=clamp(v/.9),run=clamp((v-1.3)/1.4);if(w<.06)return;
 const s=Math.sin(phase),c=Math.cos(phase),len=(.13+.12*run)*w,ux=vx/v,uz=vz/v,up=(.06+.09*run)*w;
 p.fl=[p.fl[0]+ux*s*len,.05+Math.max(0,c)*up,p.fl[2]+uz*s*len];p.fr=[p.fr[0]-ux*s*len,.05+Math.max(0,-c)*up,p.fr[2]-uz*s*len];
 p.hip=[p.hip[0]+s*.012*w,p.hip[1]-.015*w+Math.abs(c)*.035*(1+run)*w,p.hip[2]];
 p.body=[p.body[0]+(.05+.13*run)*uz*w,p.body[1]+s*.1*w,p.body[2]-.1*ux*run];
 if(arms){const a=(.15+.1*run)*w;p.l=[.25,.66+run*.12,-s*a*uz+.05+run*.06];p.r=[-.25,.66+run*.12,s*a*uz+.05+run*.06];p.lc=p.rc=.6;}
 p.k=24;
}
/** Knees soft, weight forward: waiting for the ball. */
export function ready(p:Pose,t:number,low=.07){p.hip=[p.hip[0]+Math.sin(t*2.6)*.018,p.hip[1]-low+Math.abs(Math.sin(t*5.2))*.012,-.03];p.body=[p.body[0]+.2,p.body[1],p.body[2]];p.fl=[.15,.05,.05];p.fr=[-.15,.05,-.01];p.brow=-.15;p.smile=.2;}
/** Knocked back by a blow. */
export function recoil(p:Pose,u:number){const w=swell(u,0,.07,.16,.55);if(!w)return;p.body=[p.body[0]-.38*w,p.body[1]+.25*w,p.body[2]+.12*w];p.head=[p.head[0]-.3*w,p.head[1],p.head[2]];p.hip=[p.hip[0],p.hip[1]-.05*w,p.hip[2]-.05*w];to(p.l,[.38,1,.1],w);to(p.r,[-.38,1,.1],w);p.lids=1-.85*w;p.open=.6*w;p.smile=-.7*w;}
export function rejoice(p:Pose,u:number){const w=swell(u,0,.16,.9,1.3),b=Math.abs(Math.sin(u*9));if(!w)return;to(p.r,[-.26,p.hip[1]+.78+b*.05,.05],w);to(p.l,[.26,p.hip[1]+.78+b*.05,.05],w);p.hip[1]+=b*.07*w;p.fl[1]+=b*.05*w;p.fr[1]+=b*.05*w;p.lc=p.rc=.9;p.smile=1;p.open=.6*w;p.brow=.5;}
/** Arms windmilling on the way down. */
export function flail(p:Pose,u:number){const s=Math.sin(u*17),c=Math.cos(u*17);p.l=[.36,1.2+s*.16,c*.22];p.r=[-.36,1.2-s*.16,-c*.22];p.fl=[.13,.12+.1*Math.max(0,s),c*.14];p.fr=[-.13,.12+.1*Math.max(0,-s),-c*.14];p.open=.95;p.brow=1;p.smile=-.8;p.head=[-.25,0,s*.12];p.k=30;}

// --- bowling ----------------------------------------------------------------
/** Ball cradled, arm swung back by `pull`, then four quick steps and the roll at `RELEASE.bowl`. */
export function bowl(p:Pose,pull:number,u:number,gone:number){
 if(u<1.5){
  const back=u<.3?smooth(span(u,0,.24)):1,fwd=ease.in(span(u,.3,.5)),after=smooth(span(u,.5,.74)),end=smooth(span(u,1.05,1.5)),low=swell(u,.18,.5,.95,1.45);
  const a:V3=[-.27,lerp(.5,.86,back),lerp(-.05,-.42,back)],b:V3=[-.24,.2,.34],c:V3=[-.14,1.16,.42];
  p.r=u<.5?mix3(a,b,fwd):mix3(mix3(b,c,after),p.r,end);p.rc=u<.48?.75:.1;
  to(p.l,[.44,.86,-.06],1-end);p.hip=[p.hip[0]-.02*low,p.hip[1]-.19*low,p.hip[2]+.03*low];p.body=[p.body[0]+.72*low-.2*after*(1-end),p.body[1]-.1*low,-.05*low];
  const lunge=swell(u,.34,.5,.95,1.4),step=(1-lunge)*(1-span(u,.4,.5)),s=Math.sin(u*25);
  p.fl=[.06,.05+Math.max(0,s)*.07*step,.05+.3*lunge+s*.16*step];p.fr=[lerp(-.09,.1,lunge),.05+.06*lunge+Math.max(0,-s)*.07*step,-.02-.4*lunge-s*.16*step];
  p.brow=-.3;p.k=36;return;
 }
 if(gone)return;
 const w=smooth(pull);p.r=mix3([-.1,.9,.24],[-.28,.56+.36*w,-.12-.34*w],clamp(w*4));p.l=mix3([.07,.86,.24],[.38,.84,.1],clamp(w*3));p.rc=.7;p.lc=.3;
 p.body=[p.body[0]+.1+.38*w,p.body[1]-.1*w,p.body[2]];p.hip=[p.hip[0],p.hip[1]-.07*w,p.hip[2]-.03*w];p.fl=[.08,.05,.1*w];p.fr=[-.09,.05,-.12*w];p.brow=-.25*w;p.k=20;
}
// --- golf -------------------------------------------------------------------
/** Left shoulder points at the target; the ball sits at GOLF_BALL. Returns where the club head is. */
export const GOLF_BALL:V3=[.02,.04,.42];
export function putt(p:Pose,pull:number,u:number):V3{
 // -1 is the top of the backswing, 0 the ball, +1 the finish.
 let w=-pull;if(u<1.15)w=u<.2?lerp(-Math.max(.4,pull),0,ease.in(span(u,.04,.2))):u<.42?ease.out(span(u,.2,.42)):1-smooth(span(u,.7,1.15));
 const b=Math.abs(w),x=w*.27;p.r=[x-.03,.58+b*b*.1,.3-b*.03];p.l=[x+.03,.63+b*b*.1,.3-b*.03];p.lc=p.rc=.95;p.lr=[0,.4,0];p.rr=[0,-.4,0];
 p.body=[.42-.1*Math.max(0,w),w*.5,-.03];p.hip=[w*.03,p.hip[1]-.03,-.09];p.head=[.4-.35*Math.max(0,w),p.head[1]*.2+Math.max(0,w)*.8,0];p.fl=[.15,.05,.03];p.fr=[-.15,.05,.03];p.lids=.85;p.smile=.1;p.k=u<1.15?40:22;
 return[GOLF_BALL[0]+w*.62,GOLF_BALL[1]+b*b*.34,GOLF_BALL[2]-b*.1];
}
// --- disc -------------------------------------------------------------------
/** Backhand: right shoulder points at the target. Let go at .28. */
export function disc(p:Pose,pull:number,u:number){
 const w=Math.max(.15,pull),coil=(c:number)=>{p.r=mix3([-.2,.82,.22],[.2,.84,.2],c);p.body=[.12+.1*c,.95*c,.05*c];p.hip=[.05*c,p.hip[1]-.06*c,-.02];p.l=[.3,.6,-.1*c];p.fl=[.16,.05,0];p.fr=[-.14,.05,.02];p.rc=.75;};
 if(u>1.2){coil(w*(pull?1:.35));p.brow=-.2*pull;p.k=18;return;}
 const f=ease.in(span(u,.08,.28)),e=smooth(span(u,.7,1.2)),x=1-f;
 p.r=mix3(mix3([.2,.84,.2],[-.43,.96,.1],f),[-.2,.82,.22],e);p.body=[.16,lerp(.95,-.75,f)*(1-e),-.06*f];p.hip=[lerp(.05,-.09,f)*(1-e),p.hip[1]-.05,-.02];p.l=[.38,.72,-.12*f];p.fl=[.16-.05*f,.05+.05*f*(1-e),0];p.fr=[-.18,.05,.02];p.rr=[0,0,-.4*f*(1-e)];p.rc=x>.1?.75:.05;p.open=.25*f*(1-e);p.brow=-.4;p.k=40;
}
// --- curling ----------------------------------------------------------------
/** Low in the hack, then a long gliding lunge; let go at .5. */
export function slideStone(p:Pose,pull:number,u:number){
 const go=u<1.5?smooth(span(u,.12,.42)):0,up=u<1.5?smooth(span(u,1,1.5)):1,deep=u<1.5?1-up:clamp(.55+pull*.45);
 const crouch=lerp(0,1,deep);p.hip=[p.hip[0],lerp(p.hip[1],lerp(.34,.3,go),crouch),lerp(0,lerp(-.1-.14*pull,-.12,go),crouch)];p.body=[lerp(p.body[0],lerp(.85,1.12,go),crouch),0,0];p.head=[-.75*crouch,p.head[1],0];
 p.r=mix3(p.r,mix3([-.12,.2,.34-.14*pull],[-.05,.2,.5],go),crouch);p.l=mix3(p.l,mix3([.3,.3,.2],[.4,.34,.12],go),crouch);p.rc=go>.9&&u>.5?.1:.8;
 p.fl=mix3(p.fl,mix3([.12,.05,.16],[.1,.05,.18],go),crouch);p.fr=mix3(p.fr,mix3([-.11,.05,-.14],[-.04,.1,-.62],go),crouch);p.brow=-.3;p.smile=.1;p.k=26;
}
/** Leaning on the broom, scrubbing as fast as the player does. Returns the brush head. */
export function broom(p:Pose,t:number,rub:number):V3{const s=Math.sin(t*26)*.1*clamp(rub);p.r=[-.1+s*.6,.6,.3];p.l=[.1+s*.9,.42,.42];p.lc=p.rc=.95;p.body=[.62,0,s*.4];p.hip=[p.hip[0],p.hip[1]-.1,-.08];p.head=[-.3,p.head[1]*.4,0];p.brow=-.5*rub;p.open=.35*rub;p.k=36;return[.14+s*1.6,.03,.72];}
// --- bow, hoop, bat ------------------------------------------------------------
/** The body stands side on; `yaw` and `rise` point the arrow in body space. */
export function archer(p:Pose,draw:number,u:number,yaw:number,rise:number){
 const loose=u<.6,d=loose?u<.05?1:0:draw,out=clamp(Math.max(draw*3,loose?1-span(u,.35,.6):0)),sy=p.hip[1]+.335,dir:V3=[Math.sin(yaw)*Math.cos(rise),Math.sin(rise),Math.cos(yaw)*Math.cos(rise)],at=(r:number,o=0):V3=>[.06+dir[0]*r+o,sy+.02+dir[1]*r,dir[2]*r];
 p.body=[.02,-.75*out,0];p.l=mix3([.25,.72,.14],at(.42),out);p.r=mix3(mix3([-.2,.72,.16],at(.3),out),at(-.13,-.02),d);if(loose&&u>.05)p.r=mix3([-.26,sy+.06,-.16],p.r,span(u,.25,.6));
 p.lc=1;p.rc=loose&&u>.05?.1:.85;p.fl=[.14,.05,.1];p.fr=[-.13,.05,-.08];p.lids=d>.5?.72:1;p.brow=-.3*d;p.smile=.1;p.k=loose?44:22;return dir;
}
/** Ball held in front, knees bend with `load`, then up on the toes and off the fingers at .3. */
export function jumpShot(p:Pose,load:number,u:number){
 if(u<1.05){const up=Math.sin(span(u,.12,.62)*Math.PI)*.26,a=smooth(span(u,0,.3)),e=smooth(span(u,.62,1.05)),sy=.95+up;p.hip=[0,p.hip[1]+up-.1*(1-span(u,0,.14))-.08*swell(u,.58,.66,.7,.95),0];p.fl=[.1,.05+up*.95,-.02*a];p.fr=[-.1,.05+up*.95,.02*a];p.r=mix3(mix3([-.1,sy+.16,.2],[-.09,sy+.42,.2],a),p.r,e);p.l=mix3(mix3([.08,sy+.14,.22],[.1,sy+.3,.16],a),p.l,e);p.rr=[u>.3?1.1*(1-e):-.3,0,0];p.rc=.1;p.lc=.15;p.body=[-.05,0,0];p.k=38;return;}
 const w=smooth(load);p.hip=[0,p.hip[1]-.16*w,-.05*w];p.body=[.1+.2*w,0,0];p.r=mix3([-.1,.84,.26],[-.1,.98,.24],w);p.l=mix3([.1,.84,.26],[.09,.96,.25],w);p.rr=[0,-.5,0];p.lr=[0,.5,0];p.rc=p.lc=.2;p.fl=[.12,.05,.02];p.fr=[-.12,.05,-.02];p.brow=-.2*w;p.k=20;
}
/** Two hands on the bat, left shoulder to the pitcher. Meets the ball at .1. Returns which way the barrel points. */
export function bat(p:Pose,t:number,u:number):V3{
 const swing=u<.95,f=swing?ease.inOut(span(u,0,.1)):0,g=swing?ease.out(span(u,.1,.3)):0,e=swing?smooth(span(u,.6,.95)):0,wag=swing?0:Math.sin(t*5)*.05;
 const a:V3=[-.18,1.06,.14],b:V3=[.03,.88,.36],c:V3=[.24,1.1,.06];let h=g?mix3(b,c,g):mix3(a,b,f);h=mix3(h,a,e);p.r=[h[0]-.02,h[1]+.045,h[2]];p.l=[h[0]+.02,h[1]-.03,h[2]+.01];p.lc=p.rc=1;
 const twist=lerp(lerp(-.55,.35,f),1,g);p.body=[.16,lerp(twist,-.55,e),0];p.hip=[lerp(-.05,.06,Math.max(f,g))*(1-e)-.03*e,p.hip[1]-.06,0];p.fl=[.2+.05*f*(1-e),.05,.02];p.fr=[-.17,.05+.03*g*(1-e),.02];p.head=[.05,lerp(1.05,.5,g*(1-e)),0];p.brow=-.4;p.smile=.1;p.k=swing?60:22;
 const d0:V3=[-.35+wag,.9,-.25],d1:V3=[.15,-.02,1],d2:V3=[.75,.5,-.5];return mix3(g?mix3(d1,d2,g):mix3(d0,d1,f),d0,e);
}
// --- rackets, strikers ----------------------------------------------------------
/** Paddle out toward the ball, then across the body. `hit` is body-space. */
export function paddle(p:Pose,t:number,u:number,hit:V3,reach:number,smash:boolean){
 ready(p,t);p.l=[.3,.78,.14];const sy=p.hip[1]+.335,rest:V3=[-.2,.84,.3],goal:V3=[clamp(hit[0],-.56,.5),clamp(hit[1],.7,1.3),clamp(hit[2],.2,.44)];
 if(u<.42){const f=ease.out(span(u,0,.14)),e=smooth(span(u,.2,.42)),s=Math.sign(goal[0]||-1);p.r=mix3(mix3(goal,[goal[0]-s*.34,sy+(smash?-.05:.2),.34],f),rest,e);p.body=[p.body[0]+(smash?.25*f*(1-e):0),-s*.5*f*(1-e),0];p.open=smash?.5*(1-e):0;p.k=44;}
 else{p.r=mix3(rest,[goal[0]+Math.sign(goal[0])*.05,goal[1]+(smash?.25:0),goal[2]-.12],reach);p.body[1]+=goal[0]*reach*.9;p.k=26;}
 p.rc=.9;p.body[2]+=-goal[0]*reach*.25;
}
/** Hand on a striker lying at `at` (body space) on a table `edge` metres ahead: leans, then climbs on, to get there. */
export function strikerReach(p:Pose,at:V3,top:number){
 const far=clamp((at[2]-.42)/.55),side=at[0]*.5;p.body=[.32+.95*far,-at[0]*.5,0];p.hip=[side*.5,p.hip[1]+.1*far,.02+.16*far];p.head=[-.35-.5*far,0,0];p.r=[at[0],at[1],at[2]];p.rc=.9;p.l=[.26+side*.3,top+.04,.26+.1*far];p.lc=.1;
 p.fl=[.12,.05+.1*far,-.04-.26*far];p.fr=[-.12,.05+.2*far,-.02-.34*far];p.k=34;
}
// --- fighting ---------------------------------------------------------------------
/** Sword and shield. Blade lands at .1. Returns the blade's direction. */
export function fencer(p:Pose,t:number,u:number,kind:string,guard:boolean):V3{
 const y=p.hip[1]+.335,b=Math.sin(t*6)*.012;p.body[0]+=.1;p.hip[1]-=.04;p.l=[.17,y-.1+b,.26];p.r=[-.27,y-.16-b,.18];p.lc=p.rc=1;p.brow=-.35;let d:V3=[-.12,1,.45];
 if(guard){p.l=[.04,y+.06,.34];p.body=[.22,-.25,0];p.hip[1]-=.07;p.head[0]+=.15;p.lids=.7;d=[-.5,.9,-.1];p.k=40;}
 else if(kind==='strike'&&u<.5){const w=ease.out(span(u,0,.04)),f=ease.in(span(u,.03,.11)),e=smooth(span(u,.26,.5)),top:V3=[-.3,y+.3,.0],end:V3=[.16,y-.14,.42];p.r=mix3(mix3(mix3(p.r,top,w),end,f),[-.27,y-.16,.18],e);p.body=[p.body[0]+.28*f*(1-e),lerp(-.45*w,.55,f)*(1-e),0];p.fr[2]-=.1*f*(1-e);p.fl[2]+=.16*f*(1-e);d=mix3(mix3([-.4,.9,-.5],[.75,-.1,.8],f),d,e);p.open=.5*f*(1-e);p.k=60;}
 return d;
}
/** Both fists up, then down hard at `land`. */
export function giantSlam(p:Pose,t:number,u:number,land:number){
 if(u>land+.8){const s=Math.sin(t*2.4);p.l=[.36,.66+s*.03,.14];p.r=[-.36,.66-s*.03,.14];p.lc=p.rc=.9;p.brow=-.8;p.smile=-.2;p.body[0]+=.12;return;}
 const w=smooth(span(u,0,land*.62)),f=ease.in(span(u,land*.72,land)),e=smooth(span(u,land+.3,land+.8)),y=p.hip[1]+.335;p.l=mix3(mix3(mix3(p.l,[.16,y+.4,-.02],w),[.17,.16,.42],f),p.l,e);p.r=mix3(mix3(mix3(p.r,[-.16,y+.4,-.02],w),[-.17,.16,.42],f),p.r,e);
 p.body=[lerp(-.3*w,1.05,f)*(1-e),0,0];p.hip=[0,p.hip[1]-.2*f*(1-e),-.08*f*(1-e)];p.head=[-.4*f*(1-e),0,0];p.lc=p.rc=1;p.brow=-1;p.open=.85*w*(1-e);p.smile=-.6;p.k=f>0?54:20;
}
// --- work and play -----------------------------------------------------------------
/** Hands on the wheel, leaning into turns. */
export function drive(p:Pose,turn:number,u:number){p.hip=[0,.27,-.1];p.body=[.02,0,-turn*.28];p.l=[.13,.62+turn*.05,.24];p.r=[-.13,.62-turn*.05,.24];p.lc=p.rc=.9;p.fl=[.1,.18,.3];p.fr=[-.1,.18,.3];p.head=[p.head[0]*.4,p.head[1]*.5,-turn*.15];const w=swell(u,0,.06,.2,.5);p.body[0]-=.25*w;p.open=.5*w;p.smile=.7;p.k=20;}
/** Basket overhead in both hands. */
export function basket(p:Pose,t:number,u:number,kind:string){p.l=[.17,1.3,.07];p.r=[-.17,1.3,.07];p.lc=p.rc=.5;p.head[0]-=.3;p.open=.15;p.smile=.6;if(kind==='shove'&&u<.5){const w=swell(u,0,.08,.2,.5);p.body=[0,0,Math.sin(u*26)*.32*w];p.hip[0]+=Math.sin(u*26)*.13*w;p.fl[0]+=.1*w;p.fr[0]-=.1*w;p.brow=-.7;p.k=44;}}
/** Kneeling over the next plank. Returns the hammer's direction. */
export function hammer(p:Pose,t:number,u:number,kind:string,guard:boolean):V3{
 if(kind==='bomb'&&u<.8){const w=smooth(span(u,0,.18)),f=ease.in(span(u,.18,.3)),e=smooth(span(u,.5,.8)),y=p.hip[1]+.335;p.r=mix3(mix3(mix3(p.r,[-.26,y+.3,-.16],w),[-.1,y+.1,.44],f),[-.26,.7,.1],e);p.body=[lerp(-.2*w,.3,f)*(1-e),lerp(-.4*w,.3,f)*(1-e),0];p.rc=u<.27?.8:.05;p.l=[.3,y-.05,.25];p.k=40;return[0,1,0];}
 if(guard){p.l=[.2,1.34,.08];p.r=[-.2,1.34,.08];p.lc=p.rc=.2;p.hip[1]-=.12;p.body[0]+=.05;p.head[0]-=.2;p.lids=.6;p.k=30;return[0,1,0];}
 p.hip=[0,.36,-.08];p.body=[.5,0,0];p.head[0]-=.1;p.fl=[.12,.05,.14];p.fr=[-.1,.09,-.3];p.l=[.12,.14,.4];p.lc=.6;p.rc=1;const f=kind==='hammer'&&u<.3?u<.05?1-ease.in(span(u,0,.05)):smooth(span(u,.11,.3)):1;p.r=mix3([-.05,.2,.4],[-.2,.72,.2],f);p.k=u<.3?60:20;p.brow=-.2;return mix3([.2,.16,1],[-.1,1,.1],f);
}
/** Lean against the rope. `u` since the last pull; heaves are deeper. */
export function haul(p:Pose,t:number,u:number,kind:string){const big=kind==='heave',w=swell(u,0,.07,big?.3:.1,big?.75:.38)*(big?1:.5),s=Math.sin(t*9)*.01;p.hip=[0,.5-.1*w+s,-.16-.12*w];p.body=[-.28-.45*w,0,0];p.head=[.15-.3*w,0,0];p.l=[-.17,.78+s,.3-.13*w];p.r=[-.22,.78+s,.1-.13*w];p.lc=p.rc=1;p.fl=[.13,.05,.2];p.fr=[-.13,.05,.02];p.brow=-.6-.4*w;p.open=.2+.6*w;p.smile=-.4;p.lids=1-.5*w;p.k=36;}

// --- tools ---------------------------------------------------------------------------
const UP=new THREE.Vector3(0,1,0),d=new THREE.Vector3(),q=new THREE.Quaternion();
/** Put something in a hand, pointing its +Y along `dir`. Follows the smoothed pose, so it never leaves the fist. */
export function wield(c:Character,o:THREE.Object3D,at:V3,dir:V3,dt=1,k=60){if(o.parent!==c)c.add(o);o.position.set(...at);q.setFromUnitVectors(UP,d.set(...dir).normalize());if(dt>=1)o.quaternion.copy(q);else o.quaternion.slerp(q,1-Math.exp(-k*dt));}
/** The fist itself is a little past the wrist. */
export const fist=(c:Character,s:'l'|'r'):V3=>{const v=c.hand(s);c.worldToLocal(v);return[v.x,v.y,v.z];};
