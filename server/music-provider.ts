import {musicConfig,musicConfigKey} from './music-config.js';
import {searchMusic as searchYouTube,getMusicTrack as getYouTube,youtubeId} from './youtube-provider.js';
import {searchAlternative,alternativeDetails,searchedTrack,MusicServiceError} from './alternative-provider.js';
import type {MusicTrack} from '../shared/music.js';
export {normalizeMusicTrack,youtubeId} from './youtube-provider.js';
let down={key:'',until:0};
const embedAllowed=()=>!/^(off|false|0|no)$/i.test(process.env.MUSIC_YOUTUBE_FALLBACK?.trim()||'');
export async function searchMusic(query:string){if(musicConfig().provider==='youtube')return searchYouTube(query);/* Eleven small letters are a word to look for, not a pasted video id. */const id=/^[a-z]{11}$/.test(query.trim())?undefined:youtubeId(query);return id?[await getMusicTrack(id)]:searchAlternative(query);}
/**
 * YouTube regularly locks out Invidious and Piped for days while their search keeps working.
 * A song without a relay link plays in YouTube's own player, so the table still hears it.
 */
async function embedded(id:string):Promise<MusicTrack>{const found=searchedTrack(id);if(!found)return{...await getYouTube(id),source:'youtube'};const {playbackUrl:_,...track}=found;return{...track,source:'youtube'};}
export async function getMusicTrack(id:string){
 if(musicConfig().provider==='youtube')return getYouTube(id);
 const key=musicConfigKey();if(embedAllowed()&&down.key===key&&Date.now()<down.until)return embedded(id);
 try{return(await alternativeDetails(id)).track;}
 catch(e){if(!(e instanceof MusicServiceError)||!embedAllowed())throw e;down={key,until:Date.now()+60000};try{return await embedded(id);}catch{throw e;}}
}
