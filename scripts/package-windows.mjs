import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

const stage = process.argv[2];
if (!stage) throw Error('Provide a staging directory.');
const build = spawnSync(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' });
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const folder = join(stage, 'House Rules');
mkdirSync(join(folder, 'node_modules'), { recursive: true });
for (const path of ['dist', 'dist-server', 'Start House Rules.cmd', 'Start-House-Rules.ps1']) {
  cpSync(path, join(folder, path), { recursive: true });
}
cpSync(realpathSync('node_modules/ws'), join(folder, 'node_modules/ws'), { recursive: true });
const { name, version, type, engines } = JSON.parse(readFileSync('package.json', 'utf8'));
writeFileSync(join(folder, 'package.json'), JSON.stringify({ name, version, type, engines, private: true }, null, 2));
const notices = join(folder, 'Licenses');
mkdirSync(notices);
for (const path of ['PUZZLE-DATA-LICENSE.md', 'DEEP-PICKS-DATA.md']) cpSync(join('server', path), join(notices,path));
cpSync('node_modules/three/LICENSE', join(notices, 'three-LICENSE.txt'));
cpSync('node_modules/vite/LICENSE.md', join(notices, 'vite-LICENSE.md'));
writeFileSync(join(folder, 'START HERE.txt'), `House Rules ${version}\r\n\r\n1. Extract this ZIP to a normal folder.\r\n2. Install Node.js 22.12 or newer from https://nodejs.org if needed.\r\n3. Double-click Start House Rules.cmd and open http://localhost:3000.\r\n\r\nThe terminal shows the address friends on the same network can use.\r\nPress Ctrl+C in the terminal to stop the server.\r\n`);
