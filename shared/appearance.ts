/** Public appearance only. Seat colors stay separate for game pieces and teams. */
export interface Look{
 skin:string;hair:string;style:number;top:string;outfit:number;legs:string;shoes:string;
 beard:number;glasses:number;extra:number;height:number;width:number;
}
export function readLook(input:unknown):Look|undefined{
 if(!input||typeof input!=='object'||Array.isArray(input))return;
 const {skin,hair,style,top,outfit,legs,shoes,beard,glasses,extra,height,width}=input as Look;
 if(![skin,hair,top,legs,shoes].every(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)))return;
 if(![[style,11],[outfit,5],[beard,3],[glasses,3],[extra,6]].every(([v,max])=>Number.isInteger(v)&&v>=0&&v<=max))return;
 if(![height,width].every(x=>Number.isFinite(x)&&x>=.9&&x<=1.1))return;
 return {skin,hair,style,top,outfit,legs,shoes,beard,glasses,extra,height,width};
}
