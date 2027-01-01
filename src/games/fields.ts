import {beat,bull,pathSpace,hole,hoop,includes,obstacles,swatches,symbols,teamGame,type Arcade,type Runner} from '../../shared/arcade';

const ink='#121c32',cream='#fff2ce',gold='#ffcc58',red='#ff6269',aqua='#56efd4';
const palette=['#ffc755','#58d3ff','#ff789e','#9f91ff','#b1ed67','#fa8553','#df91fc','#65e7c6'];
export const tint=(a:Arcade,i:number)=>teamGame(a.event)?i%2?red:'#63dfff':palette[i%8];

export function renderField(c:CanvasRenderingContext2D,a:Arcade,seat:number,aim?:{x:number;y:number}){
 const g=a.event,t=a.time,players=a.people,me=players[Math.max(seat,0)],idx=Math.max(0,seat);
 const box=(x:number,y:number,w:number,h:number,fill:string,r=0)=>{
  c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
 };
 const disc=(x:number,y:number,r:number,fill:string)=>{
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
 };
 const ring=(x:number,y:number,r:number,color:string,width=3)=>{
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.strokeStyle=color;c.lineWidth=width;c.stroke();
 };
 const line=(x:number,y:number,u:number,v:number,color:string,w=4)=>{
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=w;c.stroke();
 };
 const txt=(s:string,x:number,y:number,size=22,color=cream)=>{
  c.font='800 '+size+'px "Segoe UI",sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(s,x,y);
 };
 const shadow=(x:number,y:number,r:number)=>{c.fillStyle='#0004';c.beginPath();c.ellipse(x,y+5,r,r*.62,0,0,Math.PI*2);c.fill();};
 const ball=(x:number,y:number,r:number,color:string)=>{
  shadow(x,y+r*.55,r);disc(x,y,r,ink);disc(x,y,r-2,color);disc(x-r*.28,y-r*.36,r*.23,'#ffffff79');
 };
 const player=(p:Runner,i:number,r=19)=>{
  if(!p.hp)return;
  const {x,y}=p,color=tint(a,i);
  if(i===seat)ring(x,y,r+5,'white',3);
  if(p.guard>0)ring(x,y,r+11,aqua,5);
  if(p.power>0&&includes(g,'catchCoins','swords','giant'))ring(x,y,g==='giant'&&i===a.giant?142:g==='catchCoins'?115:93,'#ffe09bad',6);
  ball(x,y,r,color);txt(String(i+1),x,y,r*.95,ink);
  if(g==='swords'||g==='giant'){
   const d=Math.atan2(p.ty-y,p.tx-x);
   line(x+Math.cos(d)*r,y+Math.sin(d)*r,x+Math.cos(d)*(r+30),y+Math.sin(d)*(r+30),cream,7);
   box(x-24,y-r-19,48,9,ink,4);box(x-23,y-r-18,46*p.hp/(g==='swords'?5:i===a.giant?Math.max(5,(players.length-1)*4):3),7,aqua,3);
  }
 };
 const wood=()=>{for(let j=0;j<16;j++)box(0,j*30,800,30,j%2?'#b36b43':'#be7846');};
 const lawn=()=>{for(let j=0;j<10;j++)box(j*80,0,80,480,j%2?'#2c9069':'#309973');};
 const gauge=()=>{
  box(140,23,520,28,ink,14);box(338,23,124,28,gold,8);
  disc(150+500*beat(t),37,14,'white');
 };
 const target=(x:number,y:number)=>{[100,80,60,40,20].forEach((r,i)=>disc(x,y,r,[cream,ink,'#499af1',red,gold][i]));};
 const course=(x:number,y:number)=>{line(x,y,x,y-78,cream,5);box(x,y-80,48,28,red,4);disc(x,y,16,ink);ring(x,y,18,cream,3);};
 const color=tint(a,idx);
 const dawn=c.createLinearGradient(0,0,0,480);dawn.addColorStop(0,'#263862');dawn.addColorStop(1,'#141932');c.fillStyle=dawn;c.fillRect(0,0,800,480);
 c.lineCap='round';
 switch(g){
  case 'bowling':{
   wood();for(const y of [0,435])box(0,y,800,45,'#502e29');
   line(125,45,125,435,'#803c36',6);
   for(let i=-3;i<=3;i++)txt('›',295-Math.abs(i)*18,240+i*46,33,'#6d3723');
   for(const pin of a.pieces.filter(b=>b.type==='pin'&&b.owner===idx)){
    shadow(pin.x,pin.y,18);disc(pin.x,pin.y,17,cream);disc(pin.x,pin.y,11,red);disc(pin.x,pin.y,7,'white');
   }
   if(!a.pieces.some(b=>b.type==='ball'&&b.owner===idx)&&me.attempts<2&&!me.line)ball(65,240,23,color);
   txt(me.note||'ROLL '+Math.min(2,me.attempts+1)+' / 2',400,24);break;
  }
  case 'miniGolf':case 'frisbee':{
   lawn();
   for(const [x,y,r] of obstacles(a.round)){
    disc(x+4,y+9,r,'#0003');disc(x,y,r,g==='frisbee'?'#145646':'#b27045');
    disc(x,y-6,r-6,g==='frisbee'?'#58b361':'#f0c982');
    if(g==='frisbee')for(let j=0;j<6;j++)disc(x+Math.cos(j)*r*.52,y+Math.sin(j)*r*.52,r*.39,j%2?'#24834d':'#369952');
   }
   const h=hole(a.round);course(h.x,h.y);
   if(g==='frisbee')txt('WIND  '+(a.wind>0?'↓':'↑')+' '+Math.abs(a.wind),400,30);
   for(const [i,p] of players.entries())if(i!==idx&&!p.line&&!a.pieces.some(b=>b.owner===i))ball(p.x,p.y,13,tint(a,i));
   if(!me.line&&!a.pieces.some(b=>b.owner===idx)){ball(me.x,me.y,14,color);ring(me.x,me.y,17,cream,2);}
   txt(me.note||'SHOT '+Math.min(6,me.attempts+1)+' / 6',130,450);break;
  }
  case 'curling':{
   box(0,0,800,480,'#d6f3f6');line(0,240,800,240,'#8aafba',2);line(190,0,190,480,red,5);
   for(const [i,r] of [125,94,57,25].entries())disc(661,240,r,['#407bc6','white',red,'white'][i]);
   if(me.attempts<2)ball(65,240,19,color);
   txt('STONE '+Math.min(2,me.attempts+1)+' / 2',400,38,22,ink);break;
  }
  case 'tableTennis':case 'airHockey':{
   const tennis=g==='tableTennis';
   box(0,0,800,480,tennis?'#18766b':'#174367');box(9,9,782,462,'#b0f9ed',12);box(14,14,772,452,tennis?'#258674':'#16334b',9);
   line(400,10,400,470,'#effffa',tennis?8:3);
   if(tennis){line(14,240,786,240,'#aff1df');for(let i=0;i<48;i++)box(394,i*10,12,5,'#07292e');}
   else{ring(400,240,96,'#81efda');for(const x of [12,788]){ring(x,240,145,x<400?'#63dfff':red);box(x-9,145,18,190,x<400?'#63dfff':red,7);}}
   players.forEach((p,i)=>{
    if(tennis){box(p.x-8,p.y-47,16,94,tint(a,i),7);txt(String(i+1),p.x+(i%2?25:-25),p.y);}
    else player(p,i,29);
   });
   const b=a.pieces[0];if(b)ball(b.x,b.y,14,tennis?cream:gold);break;
  }
  case 'archery':{
   lawn();const pos=bull(t);target(pos.x,pos.y);
   txt('DRIFT  '+(a.wind>0?'→':'←')+' '+Math.abs(a.wind)+' px',145,27);
   for(let i=0;i<5;i++)line(315+i*40,452,341+i*40,452,i>=me.attempts?cream:'#124637',9);
   line(24,444,124,444,cream,3);txt('100 px',74,420,17);break;
  }
  case 'shootout':{
   wood();ring(400,46,284,'#ffe4aa');box(279,0,242,190,'#743a3e');ring(400,190,78,cream);
   const x=hoop(t);box(x-81,67,162,20,cream,6);
   for(let i=-3;i<=3;i++)line(x+i*13,122,x+i*9,171,'#fff8',3);
   disc(x,123,44,'#582923');ring(x,123,44,'#ff963c',10);
   if(me.cool<=0)ball(400,445,27,'#ff943f');txt('STREAK  '+me.streak,110,445);break;
  }
  case 'derby':{
   lawn();c.save();c.translate(365,240);c.rotate(Math.PI/4);box(-150,-150,300,300,'#bb7547',28);box(-115,-115,230,230,'#388d59');for(const x of [-135,135])for(const y of [-135,135])box(x-14,y-14,28,28,cream,3);c.restore();
   box(106,97,88,286,'#ffd04c88',12);line(150,100,150,380,gold,4);
   line(129,326,me.power>0?211:78,me.power>0?171:234,cream,16);
   if(me.line<=Math.floor(t/3))ball(780-280*(t%3),240,15,cream);
   txt('PITCH '+Math.min(5,Math.floor(t/3)+1)+' / 5',590,42);
   txt(me.note,400,420,32);break;
  }
  case 'lava':case 'panic':{
   box(0,0,800,480,g==='lava'?'#e5452f':'#171835');
   if(g==='lava')for(let i=0;i<62;i++)disc((i*169)%800,480-(i*61+58*t)%480,3+i%10,'#ffae4399');
   a.tiles.forEach((v,k)=>{
    if(v<0)return;
    const x=k%8*100,y=Math.floor(k/8)*96,bad=a.warning.includes(k);
    box(x+3,y+6,94,88,'#090e25',11);
    box(x+3,y+2,94,86,bad?Math.sin(12*t)>0?red:'#923742':g==='lava'?'#53617d':swatches[v],11);
    txt(bad?'!':g==='lava'?'':symbols[v],x+50,y+46,33,'#0007');
   });
   players.forEach((p,i)=>player(p,i));break;
  }
  case 'catchCoins':{
   for(let i=0;i<50;i++)disc(i*73%800,i*39%480,1.8,'#ffffff4a');
   box(0,451,800,30,'#228d83');
   players.forEach((p,i)=>player(p,i));break;
  }
  case 'bumpers':{
   shadow(400,248,238);disc(400,240,221,'#394466');ring(400,240,219,'#fa677a',9);ring(400,240,167,'#fff3',3);ring(400,240,84,'#fff3',3);
   for(const [i,p] of players.entries())if(p.hp){
    c.save();c.translate(p.x,p.y);c.rotate(Math.atan2(p.vy,p.vx));
    box(-29,-23,58,46,ink,12);box(-25,-19,50,38,tint(a,i),10);box(9,-15,9,30,cream,4);
    if(p.power>0)box(-57,-9,30,18,gold,6);c.restore();txt(String(i+1),p.x,p.y,20,ink);if(i===seat)ring(p.x,p.y,36,cream);
   }break;
  }
  case 'giant':case 'swords':{
   for(let i=0;i<10;i++)for(let j=0;j<6;j++)box(i*80+2,j*80+2,76,76,(i+j)%2?'#35415c':'#303953',10);
   if(me.hp)ring(me.x,me.y,g==='giant'&&idx===a.giant?142:93,'#fff6');
   players.forEach((p,i)=>player(p,i,i===a.giant&&g==='giant'?43:19));break;
  }
  case 'bridges':{
   box(0,0,800,480,'#177f98');box(0,0,89,480,'#98b94f');box(710,0,90,480,'#98b94f');
   players.forEach((p,i)=>{
    const y=85+355*(i+.5)/players.length;
    for(const dy of [-9,9])line(85,y+dy,716,y+dy,'#504042',3);
    for(let j=0;j<p.line;j++)box(88+20.8*j,y-16,19,32,'#f1b369',3);
    player({...p,x:70+p.line*21,y},i,15);
   });gauge();break;
  }
  case 'tug':{
   lawn();gauge();line(0,240,800,240,'#f0bb79',15);
   for(const x of [100,700])line(x,115,x,369,cream,5);
   players.forEach((p,i)=>player({...p,x:400+a.tug*.55+(i%2?1:-1)*(83+Math.floor(i/2)*71),y:241},i,25));
   box(389+a.tug,209,22,62,red,6);txt('BLUE',110,395);txt('RED',690,395);break;
  }
  case 'treasure':{
   lawn();
   for(let i=0;i<18;i++)disc(i*163%800,20+i*99%460,17,'#0d614f');
   for(const side of [-1,1]){
    for(let i=0;i<=10;i++){
     const x=90+62*i,y=240+side*118*Math.sin(i*Math.PI/10);
     disc(x,y,32,ink);disc(x,y,28,side<0?'#dca367':'#7cd7db');
     if(i&&i<10)txt(side<0&&i%3===0?'!':'•',x,y,25,ink);
    }
   }
   txt('RIDGE   +5   /   1 IN 3 TRAP',400,45,25);txt('RIVER   +2   /   SAFE',400,407,22);
   txt(me.route?'Route locked':'Choose a route',400,220,28);
   txt('Boots +2   ·   Shield blocks a trap or raid',400,260,19);
   // The lower track follows your current stretch of the race.
   const first=Math.max(0,me.steps-4);
   for(let i=0;i<14;i++){
    const n=i+first,x=35+i*56,space=pathSpace(n);
    box(x-24,430,48,44,n===me.steps?color:space==='stash'?gold:space==='trap'?red:'#155845',9);
    txt(String(n),x,453,20,n===me.steps||space?ink:cream);
    if(n===me.steps)ring(x,452,24,cream,3);
   }
   players.forEach((p,i)=>{
    const u=(i+1)/(players.length+1);
    player({...p,x:p.route?90+620*u:70+i%2*38,y:p.route?240+(p.route==='river'?118:-118)*Math.sin(Math.PI*u):185+Math.floor(i/2)*38},i,15);
   });
   box(684,217,58,48,gold,9);box(706,231,14,20,ink,4);break;
  }
 }
 for(const b of a.pieces){
  if(b.type==='ball'&&(g!=='bowling'||b.owner===idx))ball(b.x,b.y,g==='curling'?19:g==='bowling'?23:12,tint(a,b.owner));
  if(b.type==='hit')ball(b.x,b.y,14,cream);
  if(b.type==='coin'){ball(b.x,b.y,16,gold);txt('$',b.x,b.y,18,ink);}
  if(b.type==='bomb'){ball(b.x,b.y,18,ink);txt('×',b.x,b.y,26,red);line(b.x,b.y-17,b.x+9,b.y-28,gold);}
  if(b.type==='shot'){
   if(g==='archery')line(b.x,b.y,b.x-b.vx*.07,b.y-b.vy*.07,tint(a,b.owner),6);
   else ball(b.x,b.y-85*Math.sin(b.age*Math.PI),22-8*b.age,tint(a,b.owner));
  }
 }
 if(aim&&seat>=0&&includes(g,'bowling','miniGolf','frisbee','archery','shootout','curling')){
  if(includes(g,'bowling','frisbee','miniGolf','curling')){c.setLineDash([7,10]);line(me.x,me.y,aim.x,aim.y,cream,3);c.setLineDash([]);}
  ring(aim.x,aim.y,17,cream,3);disc(aim.x,aim.y,3,cream);
 }
}
