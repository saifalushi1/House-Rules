import {tickArcade} from './arcade.js';
import {readLook} from '../shared/appearance.js';
import { deepRecapPage } from './deep-picks.js';
import { DeepCorrection } from './deep-matching.js';
import {musicHTTP} from './music-http.js';
import {authorizeMusic,queueMusic} from './music.js';
import {searchMusic,getMusicTrack} from './music-provider.js';
import {addSpectator,removeSpectator} from './spectators.js';
import {existsSync} from 'node:fs';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { WebSocketServer, WebSocket } from 'ws';
import { act, makeRoom, note, player, tick, view } from './engine.js';
import type { Action, Room } from '../shared/types.js';
// Native Node .env loading keeps music backend configuration on the host.
if (existsSync('.env')) process.loadEnvFile('.env');
const rooms = new Map<string, Room>();
/** Players who chose to leave a running game. Their seats go when the table is back in the lobby. */
const gone=new WeakMap<Room,Set<string>>();
const sessions = new Map<string, {
    id: string;
    room?: string;
    socket?: WebSocket;
    call?: {mic:boolean; camera:boolean};
    lastSeen: number;
}>();
const root = resolve('dist');
const mime: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = createServer(async (req, res) => { try {
    if (await musicHTTP(req,res)) return;
    if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', rooms: rooms.size }));
        return;
    }
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = resolve(root, '.' + path);
    if (!file.startsWith(root + sep) && file !== root) {
        res.writeHead(403);
        res.end();
        return;
    }
    let target = file;
    try {
        if ((await stat(target)).isDirectory())
            target = resolve(target, 'index.html');
    }
    catch {
        target = resolve(root, 'index.html');
    }
    const data = await readFile(target);
    res.writeHead(200, { 'Content-Type': mime[extname(target)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    res.end(data);
}
catch {
    res.writeHead(404);
    res.end('Build House Rules first: pnpm build');
} });
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16000 });
// The socket server passes on errors of the HTTP server, so a busy port arrives here.
wss.on('error', (error: NodeJS.ErrnoException) => {
    console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. House Rules is probably running in another window: open http://localhost:${port}, or close that window and start again.` : `House Rules could not start: ${error.message}`);
    process.exit(1);
});
function send(ws: WebSocket, data: unknown) { if (ws.readyState === WebSocket.OPEN)
    ws.send(JSON.stringify(data)); }
const iceServers: RTCIceServer[] = [{urls:'stun:stun.cloudflare.com:3478'}];
const {TURN_URLS,TURN_USERNAME,TURN_CREDENTIAL}=process.env;
if(TURN_URLS && TURN_USERNAME && TURN_CREDENTIAL)
    iceServers.push({urls:TURN_URLS.split(',').map(url=>url.trim()),username:TURN_USERNAME,credential:TURN_CREDENTIAL});

function canCall(r:Room,id:string){
    return r.players.some(p=>p.id===id && p.connected) &&
        !(r.phase==='playing' && r.werewolf && (r.werewolf.phase==='night'||!r.werewolf.alive.includes(id)));
}
const gestureKinds=new Set(['emote','look','aim','type']);
/** Gestures follow the same secrecy as the table: seated players only, never through a blackout or a Werewolf night. */
function canGesture(r:Room,id:string){
    if(!canCall(r,id))return false;
    return !(r.chaos && r.chaos.blackoutUntil>Date.now() && r.chaos.blackoutPlayer!==id);
}
const lastRoster=new WeakMap<WebSocket,string>();
function syncCalls(r:Room){
    const seats=[...sessions.values()].filter(s=>s.room===r.code && s.socket);
    for(const s of seats) if(!canCall(r,s.id)) s.call=undefined;
    const members=seats.filter(s=>s.call).map(s=>({id:s.id,...s.call}));
    const roster=JSON.stringify({code:r.code,members});
    for(const s of seats){
        const ws=s.socket!;
        if(lastRoster.get(ws)!==roster){
            send(ws,{type:'callRoster',members,iceServers:s.call?iceServers:[]});
            lastRoster.set(ws,roster);
        }
    }
}
function broadcast(r: Room) { syncCalls(r); for (const s of sessions.values())
    if (s.room === r.code && s.socket)
        send(s.socket, { type: 'state', room: view(r, s.id) }); }
function code() { let c: string; do {
    c = randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
} while (rooms.has(c)); return c; }
wss.on('connection', (ws, req) => {
    let token = '';
    let count = 0, signals = 0, gestures = 0;
    let window = Date.now();
    let alive = true,musicLookupAt=0,musicLookupBusy=false;
    ws.on('pong', () => alive = true);
    const heartbeat = setInterval(() => { if (!alive) {
        ws.terminate();
        return;
    } alive = false; ws.ping(); }, 30000);
    ws.on('message', async raw => {
        try {
            if (Date.now() - window > 1000) {
                window = Date.now();
                count = signals = gestures = 0;
            }
            const msg = JSON.parse(raw.toString()) as Action;
            if (msg.type==='gesture' && ++gestures>40)
                return;
            if (msg.type==='callSignal' ? ++signals>150 : msg.type!=='gesture' && ++count>25)
                throw new Error('Slow down a little.');
            if (msg.type === 'hello') {
                if (token)
                    throw new Error('Session is already initialized.');
                // A closed tab forgets its own token. The browser still knows the last one, which reopens a seat nobody is using.
                const last=typeof msg.last==='string'?sessions.get(msg.last):undefined,kept=last&&!last.socket?rooms.get(String(msg.room||last.room||'')):undefined,mine=!!kept?.players.some(p=>p.id===last!.id)&&(msg.room?msg.room===kept!.code:kept!.phase==='playing');
                token = typeof msg.token === 'string' && sessions.has(msg.token) ? msg.token : mine ? String(msg.last) : randomBytes(24).toString('hex');
                let s = sessions.get(token);
                if (!s) {
                    s = { id: randomBytes(12).toString('hex'), lastSeen: Date.now() };
                    sessions.set(token, s);
                }
                const old = s.socket;
                s.call=undefined;
                s.socket = ws;
                if (old && old !== ws)
                    old.close(4000, 'Session opened elsewhere');
                s.lastSeen = Date.now();
                send(ws, { type: 'session', token, id: s.id });
                if (s.room) {
                    const r = rooms.get(s.room);
                    const p = r?.players.find(p => p.id === s.id)||r?.spectators?.find(p=>p.id===s.id);
                    if (r && p) {
                        p.connected = true;
                        broadcast(r);
                    }
                    else
                        s.room = undefined;
                }
                return;
            }
            const s = sessions.get(token);
            if (!s || s.socket !== ws)
                throw new Error('Connect before joining.');
            s.lastSeen = Date.now();
            // Catalog discovery is read-only and does not require a player seat.
            if(msg.type==='musicSearch'){
                try{
                    if(musicLookupBusy||Date.now()<musicLookupAt)throw Error('Wait a moment before another music search.');
                    if(typeof msg.query!=='string'||msg.query.trim().length<2||msg.query.length>500)throw Error('Search with 2–500 characters.');
                    musicLookupAt=Date.now()+800;musicLookupBusy=true;
                    try{const tracks=await searchMusic(msg.query.trim());if(s.socket===ws)send(ws,{type:'musicResults',request:msg.request,tracks});}finally{musicLookupBusy=false;}
                }catch(error){if(s.socket===ws)send(ws,{type:'musicError',request:msg.request,message:(error as Error).message});}
                return;
            }
            if (msg.type === 'create' || msg.type === 'join' || msg.type === 'watch') {
                if (s.room)
                    throw new Error('Leave your current room first.');
                if (typeof msg.name !== 'string' || !msg.name.trim())
                    throw new Error('Enter a player name.');
                let r: Room;
                if (msg.type === 'create') {
                    if (rooms.size >= 100)
                        throw new Error('The server is full.');
                    r = makeRoom(code(), s.id);
                    rooms.set(r.code, r);
                }
                else {
                    r = rooms.get(String(msg.code).toUpperCase())!;
                    if (!r)
                        throw new Error('Room not found. Check the invite code.');
                    const seat=r.players.find(p=>p.id===s.id);
                    if(seat){seat.connected=true;gone.get(r)?.delete(s.id);s.room=r.code;lastRoster.delete(ws);note(r,seat.name+' is back.');broadcast(r);return;}
                    if (msg.type!=='watch'&&r.phase !== 'lobby')
                        throw new Error('This game has started. Ask the host to return to the lobby.');
                    if (msg.type!=='watch'&&r.players.length >= r.rules.maxPlayers)
                        throw new Error('That table is full.');
                }
                if(msg.type==='watch')addSpectator(r,s.id,msg.name);else r.players.push({...player(s.id, msg.name, r.players.length),look:readLook(msg.look)});
                lastRoster.delete(ws);
                s.room = r.code;
                note(r, msg.type==='watch'?r.spectators!.at(-1)!.name+' joined the audience.':r.players.at(-1)!.name+' joined the table.');
                broadcast(r);
                return;
            }
            const r = rooms.get(s.room || '');
            if (!r)
                throw new Error('Join a room first.');
            // Body language only (aiming, emotes, glances). It never touches room state.
            if(msg.type==='gesture'){
                if(!canGesture(r,s.id))return;
                const data=JSON.stringify(msg.data??null);
                if(typeof msg.kind!=='string'||!gestureKinds.has(msg.kind)||data.length>400)return;
                for(const other of sessions.values())
                    if(other.room===r.code && other.id!==s.id && other.socket)
                        send(other.socket,{type:'gesture',from:s.id,kind:msg.kind,data:msg.data});
                return;
            }
            if(msg.type==='call'){
                s.call=msg.join===true && canCall(r,s.id) ? {mic:msg.mic===true,camera:msg.camera===true} : undefined;
                syncCalls(r);
                return;
            }
            if(msg.type==='callSignal'){
                if(!s.call || !canCall(r,s.id) || msg.to===s.id)return;
                const peer=[...sessions.values()].find(p=>p.room===r.code && p.id===msg.to);
                if(!peer?.socket || !peer.call || !canCall(r,peer.id))return;
                if(msg.event==='signal'){
                    const data=msg.data as {epoch?:string;description?:RTCSessionDescriptionInit;candidate?:RTCIceCandidateInit};
                    if(!data || typeof data.epoch!=='string'||data.epoch.length>64)return;
                    if(data.description ? !['offer','answer'].includes(data.description.type) || typeof data.description.sdp!=='string'
                        : typeof data.candidate?.candidate!=='string')return;
                }else if(msg.event!=='recover' && msg.event!=='retry')return;
                send(peer.socket,{type:'callSignal',from:s.id,event:msg.event,data:msg.data});
                return;
            }
            if (msg.type === 'deepRecap') {
                const page = deepRecapPage(r,msg.index,msg.start,msg.filter,msg.query);
                send(ws,{type:'deepRecapPage', ...page, request:msg.request});
                return;
            }
            if(msg.type==='musicAdd'){
                authorizeMusic(r,s.id);if(musicLookupBusy)throw Error('Wait a moment before adding another song.');musicLookupBusy=true;
                try{if(typeof msg.track!=='string')throw Error('Choose a song from search.');const track=await getMusicTrack(msg.track);if(s.room!==r.code||s.socket!==ws||rooms.get(r.code)!==r)return;queueMusic(r,s.id,track);broadcast(r);}finally{musicLookupBusy=false;}
                return;
            }
            if(msg.type==='takeSeat'||msg.type==='spectate'){
                if(r.phase!=='lobby')throw Error('Change roles in the lobby after this game.');
                if(msg.type==='takeSeat'){const spectator=r.spectators?.find(p=>p.id===s.id);if(!spectator)throw Error('Join the audience first.');if(r.players.length>=r.rules.maxPlayers)throw Error('That table is full.');r.players.push(player(s.id,spectator.name,r.players.length));removeSpectator(r,s.id);}
                else{const member=r.players.find(p=>p.id===s.id);if(!member)throw Error('You are already watching.');if(r.host===s.id)throw Error('The host must keep their seat.');const original=r.players;r.players=r.players.filter(p=>p.id!==s.id);try{addSpectator(r,s.id,member.name);}catch(error){r.players=original;throw error;}if(r.triviaMaster===s.id)r.triviaMaster=undefined;if(r.rpgDm===s.id)r.rpgDm=undefined;r.charadeTeams=undefined;}
                note(r,'A guest changed between player and spectator.');broadcast(r);return;
            }
            if (msg.type === 'leave') {
                const seat=r.phase==='playing'?r.players.find(p=>p.id===s.id):undefined;
                removeSpectator(r,s.id);
                // Hands and boards count on every seat, so one left mid-game is only empty until the lobby.
                if(seat){seat.connected=false;gone.set(r,(gone.get(r)??new Set()).add(s.id));note(r,seat.name+' left the table. Their seat is saved.');}
                else r.players = r.players.filter(p => p.id !== s.id);
                s.call=undefined;
                s.room = undefined;
                send(ws, { type: 'left' });
                if (r.host === s.id) {
                    r.host = r.players.find(p => p.connected)?.id || r.players[0]?.id || '';
                }
                if (!r.players.length){
                    rooms.delete(r.code);for(const guest of sessions.values())if(guest.room===r.code){guest.room=undefined;if(guest.socket)send(guest.socket,{type:'left'});}
                }
                else
                    broadcast(r);
                return;
            }
            const result = act(r, s.id, msg);
            if(msg.type==='arcInput')return;
            if (result?.peek)
                send(ws, { type: 'peek', cards: result.peek, expires: Date.now() + 4000 });
            if(msg.type==='lobby'&&gone.has(r)){
                const left=gone.get(r)!;gone.delete(r);r.players=r.players.filter(p=>p.connected||!left.has(p.id));
            }
            if (msg.type === 'kick'||msg.type==='kickSpectator') {
                for (const kicked of sessions.values())
                    if (kicked.room === r.code && !r.players.some(p => p.id === kicked.id)&&!r.spectators?.some(p=>p.id===kicked.id)) {
                        kicked.call=undefined;
                        kicked.room = undefined;
                        if (kicked.socket)
                            send(kicked.socket, { type: 'left' });
                    }
            }
            broadcast(r);
        }
        catch (error) {
            if (error instanceof DeepCorrection) {
                send(ws, { type: 'deepCorrection', accepted: error.accepted, correction: error.correction, serial: error.serial });
                return;
            }
            send(ws, { type: 'error', message: error instanceof Error ? error.message : 'Something went wrong.' });
        }
    });
    ws.on('close', () => { clearInterval(heartbeat); const s = sessions.get(token); if (s?.socket !== ws)
        return; s.call=undefined; s.socket = undefined; s.lastSeen = Date.now(); const r = rooms.get(s.room || ''); const p = r?.players.find(p => p.id === s.id)||r?.spectators?.find(p=>p.id===s.id); if (r && p) {
        p.connected = false;
        note(r, p.name+(r.spectators?.some(g=>g.id===p.id)?' disconnected from the audience.':' disconnected. Their seat is saved.'));
        broadcast(r);
    } });
});
// Fast state snapshots only for live arcade tables. Keep the existing room heartbeat.
setInterval(()=>{
 for(const r of rooms.values()){
  if(!r.arcade||r.phase!=='playing')continue;
  if(tickArcade(r)){broadcast(r);continue;}
  if(r.arcade.phase==='result')continue;
  for(const s of sessions.values())if(s.room===r.code&&s.socket&&s.socket.bufferedAmount<65536)
   send(s.socket,{type:'arcFrame',gameInstance:r.gameInstance,arcade:r.arcade});
 }
},50).unref();
setInterval(() => { for (const r of rooms.values())
    if (tick(r))
        broadcast(r); const expiry = Date.now() - 12 * 60 * 60 * 1000; for (const [key, r] of rooms)
    if (!r.players.some(p => p.connected) && ![...sessions.values()].some(s => s.room === key && s.lastSeen > expiry))
        rooms.delete(key); for (const [key, s] of sessions)
    if (!s.socket && s.lastSeen < expiry)
        sessions.delete(key); }, 500).unref();
const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => { const address = server.address();
    const listeningPort = typeof address === 'object' && address ? address.port : port;
    console.log(`House Rules server: http://localhost:${listeningPort}`); for (const nets of Object.values(networkInterfaces()))
    for (const n of nets || [])
        if (n.family === 'IPv4' && !n.internal)
            console.log(`Friends on your Wi-Fi: http://${n.address}:${listeningPort}`);
    if (process.connected) process.send?.({ port: listeningPort });
});
if (process.argv.includes('--dev')) {
    const { spawn } = await import('node:child_process');
    const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '0.0.0.0'], { stdio: 'inherit' });
    process.on('SIGINT', () => { vite.kill(); server.close(); process.exit(); });
}
