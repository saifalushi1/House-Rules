import * as THREE from 'three';
import {readLook,type Look} from '../../shared/appearance';
import type {App} from '../main';
import {Character,lookFor} from '../core/character';
import {dispose} from '../core/kit';
import {el} from './hud';
import './wardrobe.css';

const key='hr3d-character-v1';
export function savedLook(){
 try{return readLook(JSON.parse(localStorage.getItem(key)??'null'));}catch{return;}
}
export function wardrobe(app:App,name='Guest'){
 const {hud,net}=app,me=net.room?.players.find(p=>p.id===net.id);
 const original=lookFor(me?.name||name,me?.color||'#539ee7');
 let look={...(me?.look??savedLook()??original)},yaw=.25;
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-.72,.72,.94,-.94,.01,10);
 const body=hud.sheet('wardrobe',{title:'Your character',side:'center',wide:true,sub:'Your look follows you to new tables on this device.',onClose:()=>dispose(scene)});
 if(!body)return;
 const wrap=el('div','wardrobe'),stage=el('div','wardrobe-stage'),canvas=el('canvas'),options=el('div','wardrobe-options');
 canvas.width=360;canvas.height=470;canvas.setAttribute('aria-label','3D character preview');
 const light=new THREE.DirectionalLight('#fff2dc',2.1);light.position.set(3,5,4);
 scene.add(light,new THREE.HemisphereLight('#fffaff','#c8ccff',1.9));
 scene.background=new THREE.Color('#323755');
 camera.position.set(0,1.01,3);camera.lookAt(0,.8,0);
 let person:Character|undefined;
 function render(){
  if(!person)return;
  person.rotation.y=yaw;person.update(.016,0);
  const renderer=app.e.renderer,ratio=renderer.getPixelRatio(),old=renderer.getViewport(new THREE.Vector4());
  const w=Math.min(canvas.width,renderer.domElement.width,renderer.domElement.height*360/470),h=w*470/360;
  try{
   renderer.setViewport(0,0,w/ratio,h/ratio);renderer.render(scene,camera);
   canvas.getContext('2d')!.drawImage(renderer.domElement,0,renderer.domElement.height-h,w,h,0,0,360,470);
  }finally{renderer.setViewport(old);}
 }
 function remake(){
  if(person)dispose(person);
  person=new Character(look);person.set('stand');scene.add(person);
  for(let i=0;i<15;i++)person.update(.03,i*.03);
  render();
 }
 function button(label:string,click:()=>void,main=false){
  const b=el('button','pill small tone-'+(main?'main':'plain'));b.textContent=label;b.onclick=click;return b;
 }
 const rotate=el('div','row');
 rotate.append(button('Turn left',()=>{yaw-=Math.PI/4;render();}),button('Turn right',()=>{yaw+=Math.PI/4;render();}));
 let drag=0;
 canvas.onpointerdown=e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{if(!canvas.hasPointerCapture(e.pointerId))return;yaw+=(e.clientX-drag)*.018;drag=e.clientX;render();};
 stage.append(canvas,rotate);
 function field(text:string,control:HTMLElement){
  const label=el('label');label.append(el('span','',text),control);options.append(label);
 }
 function pick(k:'style'|'outfit'|'glasses'|'beard'|'extra',text:string,values:string[]){
  const select=el('select');
  values.forEach((v,i)=>{if(v)select.add(new Option(v,String(i)));});
  select.value=String(look[k]);select.onchange=()=>{look[k]=Number(select.value);remake();};field(text,select);
 }
 function color(k:'skin'|'hair'|'legs'|'shoes'|'top',text:string){
  const c=el('input');c.type='color';c.value=look[k];c.oninput=()=>{look[k]=c.value;remake();};field(text,c);
 }
 function draw(){
  options.replaceChildren();
  pick('style','Hair & headwear',['Side part','Swept back','Bob','Long','Bun','Ponytail','Curls','Buzz cut','Hijab','Beanie','Cap','Spikes']);
  color('skin','Skin tone');color('hair','Hair color');
  pick('beard','Facial hair',['None','Full beard','Moustache','Goatee']);
  pick('glasses','Glasses',['None','Round','Gold','Red']);
  pick('outfit','Outfit',['Hoodie','T-shirt','Collared shirt','Jacket','Stripes','Zip-up']);
  color('top','Top');color('legs','Pants');color('shoes','Shoes');
  if(look.extra>4)look.extra=4;
  pick('extra','Accessory',['Headphones','Earring','Chain','Scarf','None']);
  for(const k of ['height','width'] as const){
   const range=el('input');range.type='range';range.min='90';range.max='110';range.value=String(Math.round(look[k]*100));
   range.oninput=()=>{look[k]=Number(range.value)/100;remake();};field(k==='height'?'Height':'Build',range);
  }
  remake();
 }
 const footer=el('div','wardrobe-actions');
 footer.append(button('Shuffle',()=>{look=lookFor(String(Math.random()),'#'+new THREE.Color().setHSL(Math.random(),.68,.52).getHexString());draw();}),
 button('Reset',()=>{look={...original};draw();}),button('Save look',()=>{
  const current=net.room;
  if(current?.phase==='lobby'&&current.players.some(p=>p.id===net.id))net.send({type:'appearance',look});
  let note=current&&current.phase!=='lobby'?'Saved for your next table.':'Character saved.';
  try{localStorage.setItem(key,JSON.stringify(look));}catch{note='Browser storage unavailable. Your look won’t persist.';}
  hud.closeSheet('wardrobe');hud.toast(note);
 },true));
 wrap.append(stage,options);body.append(wrap);body.parentElement!.append(footer);draw();
}
