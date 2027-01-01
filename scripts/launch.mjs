import { spawn } from 'node:child_process';

const [cloudflared] = process.argv.slice(2);
const server = spawn(process.execPath, ['dist-server/server/index.js'], {
  stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
});
let tunnel;
let stopping = false;

function stop() {
  stopping = true;
  tunnel?.kill();
  server.kill();
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
if (process.platform === 'win32') process.on('SIGBREAK', stop);

server.once('message', ({ port }) => {
  if (stopping) return;
  console.log('Keep this window open while playing. Press Ctrl+C to stop.');
  if (!cloudflared) return;

  console.log('Opening a Cloudflare Quick Tunnel. Use the HTTPS URL below to invite friends.');
  tunnel = spawn(cloudflared, ['tunnel', '--url', `http://127.0.0.1:${port}`], {
    stdio: ['ignore', 'inherit', 'inherit'],
    windowsHide: true,
  });
  tunnel.on('error', (error) => {
    console.warn(`Could not start Cloudflare Tunnel: ${error.message}. House Rules is still available locally.`);
  });
  tunnel.on('exit', () => {
    if (!stopping) console.warn('Cloudflare Tunnel stopped. House Rules is still available locally.');
  });
});

server.on('error', (error) => {
  console.error(`Could not start House Rules: ${error.message}`);
  process.exitCode = 1;
});
server.on('exit', (code) => {
  process.exitCode = stopping ? 0 : (code ?? 1);
  stopping = true;
  tunnel?.kill();
});
