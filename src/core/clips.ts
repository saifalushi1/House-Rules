import {clamp,ease,lerp,smooth,type V3} from './kit';
import type {Clip,Pose} from './character';

const mix3=(a:V3,b:V3,t:number):V3=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
/** 0→1→0 over the clip with soft shoulders. */
const hump=(t:number,a:number,b:number,c:number,d:number)=>t<b?smooth((t-a)/(b-a)):1-smooth((t-c)/(d-c));
const add=(a:V3,x:number,y:number,z:number):V3=>[a[0]+x,a[1]+y,a[2]+z];
/** Shoulder height for the current stance, so gestures work seated and standing. */
const sh=(p:Pose)=>p.hip[1]+.34;
const wrapClip=(seconds:number,f:(t:number,p:Pose)=>void):Clip=>(t,p)=>{f(t,p);return t>=seconds;};

/** Every emote and table gesture, authored as code on top of whatever the body is already doing. */
export const clips={
 // idle business
 drum:wrapClip(2.2,(t,p)=>{p.rc=.25+.25*Math.sin(t*22);p.r=add(p.r,0,.012*Math.abs(Math.sin(t*11)),0);p.k=26;}),
 scratch:wrapClip(2.1,(t,p)=>{const w=hump(t,0,.4,1.7,2.1);p.r=mix3(p.r,[-.13,sh(p)+.34+Math.sin(t*19)*.014,.02],w);p.rc=lerp(p.rc,.55,w);p.head=add(p.head,.08*w,0,.16*w);p.brow=.3*w;}),
 stretch:wrapClip(3,(t,p)=>{const w=hump(t,0,.7,2.2,3);p.l=mix3(p.l,[.2,sh(p)+.45,-.02],w);p.r=mix3(p.r,[-.2,sh(p)+.45,-.02],w);p.body=add(p.body,-.18*w,0,.08*Math.sin(t*2)*w);p.head=add(p.head,-.25*w,0,0);p.lids=1-.85*w;p.open=.65*w;p.lc=p.rc=.8;}),
 chin:wrapClip(3.4,(t,p)=>{const w=hump(t,0,.5,2.9,3.4);p.r=mix3(p.r,[-.05,sh(p)+.08,.2],w);p.rc=.8;p.body=add(p.body,.1*w,0,0);p.head=add(p.head,.03*w,.1*w,-.05*w);p.brow=.35*w;p.smile=.05;}),
 nodAlong:wrapClip(2.6,(t,p)=>{const w=hump(t,0,.3,2.2,2.6);p.head=add(p.head,.11*Math.max(0,Math.sin(t*8))*w,0,0);p.body=add(p.body,0,0,.04*Math.sin(t*4)*w);p.smile=.6;}),
 shift:wrapClip(1.6,(t,p)=>{const w=hump(t,0,.5,1.1,1.6);p.hip=add(p.hip,.04*w,-.01*w,0);p.body=add(p.body,0,0,-.07*w);}),
 lookAround:wrapClip(2.8,(t,p)=>{p.head=add(p.head,0,Math.sin(t*2.2)*.6,0);p.body=add(p.body,0,Math.sin(t*2.2)*.18,0);}),
 // social
 wave:wrapClip(1.9,(t,p)=>{const w=hump(t,0,.28,1.5,1.9);p.r=mix3(p.r,[-.33-Math.sin(t*13)*.07,sh(p)+.36,.1],w);p.rr=[0,0,-Math.sin(t*13)*.35*w];p.rc=.02;p.smile=1;p.open=.4*w;p.head=add(p.head,0,0,-.1*w);p.k=20;}),
 clap:wrapClip(2.2,(t,p)=>{const w=hump(t,0,.22,1.85,2.2),g=.035+.07*Math.abs(Math.sin(t*13));p.l=mix3(p.l,[g,sh(p)-.02,.3],w);p.r=mix3(p.r,[-g,sh(p)-.02,.3],w);p.lr=[0,.9*w,0];p.rr=[0,-.9*w,0];p.lc=p.rc=.05;p.smile=.95;p.open=.25*w;p.k=30;}),
 laugh:wrapClip(2.4,(t,p)=>{const w=hump(t,0,.25,1.9,2.4),b=Math.sin(t*17);p.body=add(p.body,(-.12+b*.04)*w,0,b*.015);p.head=add(p.head,(-.22+b*.06)*w,0,.06*w);p.smile=1;p.open=(.65+.25*b)*w;p.lids=1-.8*w;p.r=mix3(p.r,[-.06,p.hip[1]+.2,.17],w);p.k=24;}),
 cheer:wrapClip(2.1,(t,p)=>{const w=hump(t,0,.2,1.65,2.1),b=Math.abs(Math.sin(t*9));p.l=mix3(p.l,[.25,sh(p)+.42+b*.05,.05],w);p.r=mix3(p.r,[-.25,sh(p)+.42+b*.05,.05],w);p.hip=add(p.hip,0,b*.075*w,0);p.lc=p.rc=.95;p.smile=1;p.open=.75*w;p.brow=.6*w;p.head=add(p.head,-.15*w,0,0);p.k=24;}),
 cry:wrapClip(2.8,(t,p)=>{const w=hump(t,0,.4,2.3,2.8);p.l=mix3(p.l,[.07,sh(p)+.2,.19],w);p.r=mix3(p.r,[-.07,sh(p)+.2,.19],w);p.lc=p.rc=.85;p.head=add(p.head,.3*w,0,Math.sin(t*4)*.05);p.body=add(p.body,.16*w,0,Math.sin(t*14)*.014);p.smile=-1;p.open=.3*w;p.lids=.15;}),
 facepalm:wrapClip(2.3,(t,p)=>{const w=hump(t,.1,.45,1.8,2.3);p.r=mix3(p.r,[-.03,sh(p)+.27,.2],w);p.rc=.15;p.rr=[.4*w,0,0];p.head=add(p.head,.24*w,0,Math.sin(t*5)*.06*w);p.body=add(p.body,.1*w,0,0);p.smile=-.4;p.lids=1-.95*w;}),
 point:wrapClip(1.8,(t,p)=>{const w=hump(t,0,.2,1.4,1.8);p.r=mix3(p.r,[-.13,sh(p)+.04,.5],w);p.rc=.55;p.body=add(p.body,.14*w,.12*w,0);p.brow=-.5*w;p.k=24;}),
 shrug:wrapClip(1.7,(t,p)=>{const w=hump(t,0,.3,1.2,1.7);p.l=mix3(p.l,[.33,sh(p)-.06,.17],w);p.r=mix3(p.r,[-.33,sh(p)-.06,.17],w);p.lr=[-1.1*w,0,0];p.rr=[-1.1*w,0,0];p.lc=p.rc=.08;p.head=add(p.head,0,0,.2*w);p.brow=.7*w;p.smile=-.2;}),
 think:wrapClip(2.6,(t,p)=>{const w=hump(t,0,.4,2.1,2.6);p.r=mix3(p.r,[-.06,sh(p)+.09+Math.sin(t*7)*.006,.19],w);p.rc=.7;p.head=add(p.head,-.12*w,.18*w,.09*w);p.brow=.55*w;p.smile=-.1;}),
 yes:wrapClip(1.1,(t,p)=>{p.head=add(p.head,Math.sin(t*15)*.2*hump(t,0,.1,.8,1.1),0,0);p.smile=.8;p.k=26;}),
 no:wrapClip(1.2,(t,p)=>{p.head=add(p.head,0,Math.sin(t*15)*.38*hump(t,0,.1,.9,1.2),0);p.smile=-.5;p.brow=-.4;p.k=26;}),
 dance:wrapClip(4.2,(t,p)=>{const w=hump(t,0,.3,3.8,4.2),b=Math.sin(t*8),c=Math.sin(t*4);p.hip=add(p.hip,b*.06*w,Math.abs(b)*.03*w,0);p.body=add(p.body,.03,c*.3*w,-b*.13*w);p.l=mix3(p.l,[.27,sh(p)+.05+b*.16,.2+c*.06],w);p.r=mix3(p.r,[-.27,sh(p)+.05-b*.16,.2-c*.06],w);p.lc=p.rc=.9;p.head=add(p.head,.08*Math.abs(b),0,b*.12*w);p.smile=1;p.lids=.8;p.k=20;}),
 flex:wrapClip(2.2,(t,p)=>{const w=hump(t,0,.3,1.8,2.2);p.l=mix3(p.l,[.24,sh(p)+.2,.04],w);p.r=mix3(p.r,[-.24,sh(p)+.2,.04],w);p.lc=p.rc=1;p.smile=.8;p.brow=-.3;p.body=add(p.body,-.08*w,Math.sin(t*4)*.16*w,0);}),
 angry:wrapClip(1.9,(t,p)=>{const w=hump(t,0,.2,1.5,1.9),b=Math.max(0,Math.sin(t*14));p.l=mix3(p.l,[.2,sh(p)-.02+b*.09,.26],w);p.r=mix3(p.r,[-.2,sh(p)-.02+(1-b)*.09,.26],w);p.lc=p.rc=1;p.body=add(p.body,.12*w,0,0);p.brow=-1;p.smile=-.8;p.open=.5*w;p.head=add(p.head,.05,Math.sin(t*20)*.05*w,0);p.k=26;}),
 gasp:wrapClip(1.8,(t,p)=>{const w=hump(t,0,.12,1.3,1.8);p.l=mix3(p.l,[.07,sh(p)+.13,.18],w);p.r=mix3(p.r,[-.07,sh(p)+.13,.18],w);p.lc=p.rc=.3;p.body=add(p.body,-.16*w,0,0);p.open=.8*w;p.brow=1;p.smile=-.2;p.k=26;}),
 sleepy:wrapClip(2.6,(t,p)=>{const w=hump(t,0,.6,2,2.6);p.r=mix3(p.r,[-.03,sh(p)+.16,.19],w);p.open=.75*w;p.lids=1-.95*w;p.head=add(p.head,-.2*w,0,.1*w);}),
 // table business
 /** Slam the table: calling a bluff, losing a hand. */
 slam:wrapClip(1.2,(t,p)=>{const u=t<.3?ease.out(t/.3):1-ease.in(clamp((t-.3)/.1)),hold=hump(t,.4,.42,.9,1.2),y=.76;p.r=t<.4?[-.16,lerp(y,sh(p)+.34,u),.3]:mix3(p.r,[-.14,y,.4],hold);p.rc=t<.4?.95:.1;p.body=add(p.body,t<.4?-.1*u:.26*hold,0,0);p.hip=add(p.hip,0,.06*hold,.02*hold);p.brow=-1;p.smile=-.5;p.open=t>.3?.8*hold:.2;p.k=34;}),
 knock:wrapClip(.9,(t,p)=>{const w=hump(t,0,.14,.68,.9);p.r=mix3(p.r,[-.15,.76+Math.max(0,Math.sin(t*19))*.07,.37],w);p.rc=1;p.k=32;}),
 /** Take a card out of the fan and put it down in front. */
 placeCard:wrapClip(.95,(t,p)=>{const pick:V3=[.02,.93,.27],put:V3=[-.05,.78,.46],w=t<.26?smooth(t/.26):1;p.r=t<.32?mix3(p.r,pick,w):t<.66?mix3(pick,put,ease.inOut((t-.32)/.34)):mix3(put,p.r,smooth((t-.66)/.29));p.rc=.55;p.body=add(p.body,.16*hump(t,.25,.6,.68,.95),0,0);p.k=26;}),
 drawCard:wrapClip(.95,(t,p)=>{const reach:V3=[-.1,.78,.47],fan:V3=[.02,.94,.27];p.r=t<.32?mix3(p.r,reach,smooth(t/.32)):t<.68?mix3(reach,fan,ease.inOut((t-.32)/.36)):mix3(fan,p.r,smooth((t-.68)/.27));p.rc=.5;p.body=add(p.body,.14*hump(t,.05,.32,.36,.7),0,0);p.k=26;}),
 /** Sweep both hands to gather a pile or pot. */
 rake:wrapClip(1.3,(t,p)=>{const w=hump(t,0,.4,.55,1.3);p.l=mix3(p.l,[.24,.78,.46],w);p.r=mix3(p.r,[-.24,.78,.46],w);p.lr=[0,.6*w,0];p.rr=[0,-.6*w,0];p.body=add(p.body,.24*w,0,0);p.k=20;}),
 pushChips:wrapClip(.95,(t,p)=>{const w=hump(t,0,.22,.55,.95);p.r=mix3(p.r,[-.09,.78,lerp(.34,.48,smooth((t-.15)/.3))],w);p.rc=.15;p.body=add(p.body,.13*w,0,0);p.k=24;}),
 fold:wrapClip(.8,(t,p)=>{const w=hump(t,0,.16,.38,.8);p.r=mix3(p.r,[-.12,.86,lerp(.26,.5,smooth((t-.12)/.2))],w);p.rr=[-.7*w,0,0];p.rc=.1;p.smile=-.3;p.k=28;}),
 tap:wrapClip(.7,(t,p)=>{const w=hump(t,0,.13,.5,.7);p.r=mix3(p.r,[-.12,.762+Math.max(0,Math.sin(t*22))*.045,.4],w);p.rc=.35;p.k=32;}),
 waveOff:wrapClip(.9,(t,p)=>{const w=hump(t,0,.16,.66,.9);p.r=mix3(p.r,[-.12+Math.sin(t*15)*.12,.82,.4],w);p.rc=.04;p.k=28;}),
 peek:wrapClip(1.6,(t,p)=>{const w=hump(t,0,.3,1.2,1.6);p.body=add(p.body,.14*w,0,.22*w);p.hip=add(p.hip,.05*w,0,0);p.head=add(p.head,0,0,.12*w);p.lids=.7;p.brow=.5;}),
 /** Dice: shake is an overlay loop; this is the release. */
 throwDice:wrapClip(.75,(t,p)=>{const u=smooth(t/.22);p.r=t<.22?mix3([-.12,.95,.28],[-.14,.9,.5],u):mix3([-.14,.9,.5],p.r,smooth((t-.4)/.35));p.rc=t<.14?.8:.05;p.body=add(p.body,.2*hump(t,0,.2,.35,.75),0,0);p.k=30;}),
 throwDart:wrapClip(.85,(t,p)=>{const a:V3=[-.16,sh(p)+.2,.04],b:V3=[-.12,sh(p)+.1,.42];p.r=t<.16?mix3(a,b,ease.in(t/.16)):mix3(b,p.r,smooth((t-.38)/.47));p.rc=t<.12?.7:.05;p.body=add(p.body,.12*hump(t,0,.16,.4,.85),.1,0);p.k=38;}),
 throwBall:wrapClip(.95,(t,p)=>{const a:V3=[-.18,sh(p)+.08,.1],b:V3=[-.14,sh(p)+.26,.38];p.r=t<.2?mix3(a,b,ease.out(t/.2)):mix3(b,p.r,smooth((t-.5)/.45));p.rc=t<.14?.6:.05;p.rr=[t>.14?.8*hump(t,.14,.24,.5,.95):0,0,0];p.hip=add(p.hip,0,.03*hump(t,0,.2,.35,.8),0);p.k=34;}),
 throwOver:wrapClip(.9,(t,p)=>{const a:V3=[-.24,sh(p)+.3,-.12],b:V3=[-.12,sh(p)+.1,.42];p.r=t<.28?mix3(p.r,a,smooth(t/.28)):t<.42?mix3(a,b,ease.in((t-.28)/.14)):mix3(b,p.r,smooth((t-.5)/.4));p.rc=t<.38?.8:.05;p.body=add(p.body,t<.3?-.12:.2*hump(t,.3,.42,.5,.9),t<.3?-.2:.1,0);p.k=34;}),
 jab:wrapClip(.42,(t,p)=>{const w=hump(t,0,.1,.18,.42);p.r=mix3([-.12,sh(p)+.02,.2],[-.03,sh(p)+.04,.5],w);p.l=[.12,sh(p)+.05,.2];p.lc=p.rc=1;p.body=add(p.body,.1*w,.3*w,0);p.brow=-.8;p.k=42;}),
 hook:wrapClip(.6,(t,p)=>{const w=hump(t,.08,.22,.28,.6),b=hump(t,0,.1,.1,.2);p.l=mix3([.14,sh(p)+.03,.2],[-.08,sh(p)+.08,.42],w);p.l=add(p.l,.16*b,0,-.1*b);p.r=[-.12,sh(p)+.05,.2];p.lc=p.rc=1;p.body=add(p.body,.08*w,-.6*w+.35*b,0);p.brow=-1;p.k=38;}),
 block:wrapClip(.7,(t,p)=>{const w=hump(t,0,.08,.5,.7);p.l=mix3([.12,sh(p),.2],[.055,sh(p)+.16,.2],w);p.r=mix3([-.12,sh(p),.2],[-.055,sh(p)+.16,.2],w);p.lc=p.rc=1;p.body=add(p.body,.14*w,0,0);p.head=add(p.head,.2*w,0,0);p.lids=.6;p.k=36;}),
 hit:wrapClip(.8,(t,p)=>{const w=hump(t,0,.07,.3,.8);p.body=add(p.body,-.34*w,.2*w,.12*w);p.head=add(p.head,-.45*w,.4*w,0);p.hip=add(p.hip,0,0,-.06*w);p.lids=1-.9*w;p.open=.6*w;p.smile=-.8;p.k=38;}),
 dodge:wrapClip(.9,(t,p)=>{const w=hump(t,0,.15,.5,.9);p.body=add(p.body,.1*w,0,.4*w);p.hip=add(p.hip,.1*w,-.05*w,0);p.brow=1;p.k=30;}),
 jump:wrapClip(.9,(t,p)=>{const c=hump(t,0,.12,.16,.3),u=clamp((t-.22)/.45),y=Math.sin(u*Math.PI)*.3;p.hip=add(p.hip,0,y-.12*c,0);p.fl=add(p.fl,0,y*.9,0);p.fr=add(p.fr,0,y*.9,0);p.l=[.3,sh(p)+.1+y*.6,.05];p.r=[-.3,sh(p)+.1+y*.6,.05];p.smile=1;p.open=.5;p.k=36;}),
 collapse:wrapClip(3.6,(t,p)=>{const w=hump(t,0,.5,2.8,3.6);p.body=add(p.body,.75*w,0,.05*w);p.head=add(p.head,.35*w,.5*w,0);p.l=mix3(p.l,[.24,.76,.45],w);p.r=mix3(p.r,[-.24,.76,.45],w);p.smile=-1;p.lids=.2;p.k=12;}),
 write:wrapClip(1.4,(t,p)=>{p.r=[-.08+Math.sin(t*17)*.02,.775,.36+Math.cos(t*11)*.014];p.rc=.7;p.head=add(p.head,.22,0,0);p.k=26;}),
} satisfies Record<string,Clip>;
export type ClipName=keyof typeof clips;
/** Emotes offered on the player radial, in order. */
export const emotes:{clip:ClipName;label:string;icon:string}[]=[
 {clip:'wave',label:'Wave',icon:'wave'},{clip:'laugh',label:'Laugh',icon:'laugh'},{clip:'clap',label:'Clap',icon:'clap'},{clip:'cheer',label:'Cheer',icon:'cheer'},
 {clip:'dance',label:'Dance',icon:'dance'},{clip:'gasp',label:'Gasp',icon:'gasp'},{clip:'think',label:'Hmm',icon:'think'},{clip:'shrug',label:'Shrug',icon:'shrug'},
 {clip:'facepalm',label:'Facepalm',icon:'facepalm'},{clip:'angry',label:'Rage',icon:'angry'},{clip:'cry',label:'Cry',icon:'cry'},{clip:'flex',label:'Flex',icon:'flex'},
];
/** Standing or seated overlays used by games. */
export const holdCards:Clip=(t,p)=>{const y=p.hip[1]+.36;p.l=[.1,y+.02+Math.sin(t*1.7)*.004,.285];p.lr=[-.5,.5,0];p.lc=.75;p.head=add(p.head,.08,0,0);};
export const guard:Clip=(t,p)=>{const y=sh(p)+.06,b=Math.sin(t*7)*.012;p.l=[.11,y+b,.22];p.r=[-.11,y-b,.22];p.lc=p.rc=1;p.body=add(p.body,.12,.15,0);p.hip=add(p.hip,Math.sin(t*3.5)*.03,Math.abs(Math.sin(t*7))*.015,0);p.brow=-.4;};
export const shakeDice:Clip=(t,p)=>{p.r=[-.1+Math.sin(t*34)*.022,p.hip[1]+.42+Math.sin(t*27)*.03,.27];p.l=[.0+Math.sin(t*34)*.022,p.hip[1]+.44+Math.sin(t*27)*.03,.27];p.lc=p.rc=.75;p.lr=[0,.7,0];p.rr=[0,-.7,0];p.smile=.7;p.k=34;};
export const aimDart:Clip=(t,p)=>{p.r=[-.15,sh(p)+.2+Math.sin(t*2)*.004,.06];p.rc=.7;p.l=[.22,p.hip[1]+.12,.12];p.body=add(p.body,.06,.32,0);p.fl=[.05,.05,.14];p.fr=[-.1,.05,-.16];p.lids=.8;p.brow=-.25;p.smile=0;};
export const aimBall:Clip=(t,p)=>{p.r=[-.17,sh(p)+.08+Math.sin(t*3)*.012,.12];p.rc=.6;p.l=[.2,p.hip[1]+.2,.2];p.body=add(p.body,.09,.1,0);p.fl=[.09,.05,.08];p.fr=[-.09,.05,-.1];p.brow=-.15;p.smile=.15;};
export const typing:Clip=(t,p)=>{p.l=[.12+Math.sin(t*9)*.03,.79+Math.abs(Math.sin(t*15))*.02,.38];p.r=[-.12+Math.cos(t*8)*.03,.79+Math.abs(Math.cos(t*13))*.02,.38];p.lc=p.rc=.3;p.k=28;};
export const armsCrossed:Clip=(_t,p)=>{const y=sh(p)-.12;p.l=[-.09,y,.2];p.r=[.09,y-.03,.19];p.lc=p.rc=.5;p.brow=-.2;};
