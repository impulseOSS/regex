import fs from 'node:fs';
import path from 'node:path';
import type { ServerRuntime } from '../runtime.ts';
import { pack } from '../archive.ts';
import { withDatabaseFile } from '../sql.ts';
import { DAY, HOUR } from '../util.ts';
import { createDirectory, createFile, toArchiveEntries, walk } from '../vfs.ts';

const icon = () => fs.readFileSync(path.resolve(import.meta.dirname, '../../../public/android-chrome-192x192.png'));

const SERVER_PROPERTIES = `#Minecraft server properties
allow-flight=false
difficulty=normal
enable-command-block=false
enforce-secure-profile=true
gamemode=survival
hardcore=false
level-name=world
max-players=20
motd=A Minecraft Server
online-mode=true
pvp=true
server-ip=0.0.0.0
server-port=25565
simulation-distance=10
spawn-protection=16
view-distance=10
white-list=false
`;

const PAPER_GLOBAL = `# This is the global configuration file for Paper.
_version: 29
chunk-loading-basic:
  autoconfig-send-distance: true
  player-max-chunk-generate-rate: -1.0
  player-max-chunk-load-rate: 100.0
messages:
  kick:
    authentication-servers-down: <lang:multiplayer.disconnect.authservers_down>
    connection-throttle: Connection throttled! Please wait before reconnecting.
spam-limiter:
  incoming-packet-threshold: 300
timings:
  enabled: true
`;

const players = JSON.stringify(
  [
    { uuid: '069a79f4-44e9-4726-a5be-fca90e38aaf5', name: 'Notch', level: 4, bypassesPlayerLimit: true },
    { uuid: '853c80ef-3c37-49fd-aa49-938b674adae6', name: 'jeb_', level: 2, bypassesPlayerLimit: false },
  ],
  null,
  2,
);

const minecraftLog = Array.from(
  { length: 160 },
  (_, index) =>
    `[${String(8 + Math.floor(index / 60)).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}:17] [Server thread/${index % 23 === 7 ? 'WARN' : 'INFO'}]: ${
      ['Saving the game', 'Alex joined the game', 'Alex left the game', '<Steve> anyone at spawn?'][index % 4]
    }`,
).join('\n');

const jar = (name: string, version: string) => {
  const root = createDirectory();
  root.children.set('plugin.yml', createFile(`name: ${name}\nversion: ${version}\nmain: com.example.${name}\n`));
  return pack('zip', toArchiveEntries('', root));
};

/** A plugin's SQLite file, for the query view of the file manager. */
function economyDatabase(): Buffer {
  return withDatabaseFile(Buffer.alloc(0), (db) => {
    db.exec(`
      CREATE TABLE accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, balance REAL NOT NULL DEFAULT 0);
      INSERT INTO accounts (name, balance) VALUES ('Notch', 1200.5), ('jeb_', 88), ('Steve', 431.25), ('Alex', 0);
    `);
  }).content;
}

const MINECRAFT: Record<string, Buffer | string> = {
  '/server.properties': SERVER_PROPERTIES,
  '/ops.json': players,
  '/whitelist.json': '[]\n',
  '/banned-players.json': '[]\n',
  '/bukkit.yml':
    'settings:\n  allow-end: true\n  warn-on-overload: true\nspawn-limits:\n  monsters: 70\n  animals: 10\n',
  '/spigot.yml':
    'settings:\n  debug: false\n  restart-on-crash: true\nworld-settings:\n  default:\n    view-distance: default\n',
  '/config/paper-global.yml': PAPER_GLOBAL,
  '/config/paper-world-defaults.yml':
    '_version: 31\nanticheat:\n  anti-xray:\n    enabled: false\n    engine-mode: 1\n',
  '/server.jar': jar('Paper', '1.21.4'),
  '/plugins/EssentialsX.jar': jar('EssentialsX', '2.21.0'),
  '/plugins/Essentials/config.yml':
    '# Essentials configuration\nops-name-color: "4"\nnickname-prefix: "~"\nstarting-balance: 0\nkits:\n  tools:\n    delay: 10\n    items:\n      - stone_sword 1\n      - stone_pickaxe 1\n',
  '/plugins/LuckPerms.jar': jar('LuckPerms', '5.4.150'),
  '/plugins/LuckPerms/config.yml': 'server: global\nstorage-method: h2\n',
  '/logs/latest.log': minecraftLog,
  '/world/level.dat': Buffer.from([10, 0, 0, 10, 0, 4, 68, 97, 116, 97, 0, 0]),
  '/world/region/r.0.0.mca': Buffer.alloc(8192),
  '/world_nether/level.dat': Buffer.from([10, 0, 0, 10, 0, 4, 68, 97, 116, 97, 0, 0]),
  '/README.md':
    '# Survival SMP\n\nFiles in this directory only exist in memory, they are back to this state after the dev server restarts.\n',
};

const NODE: Record<string, Buffer | string> = {
  '/package.json': `${JSON.stringify(
    { name: 'bot', version: '1.4.0', type: 'module', main: 'index.js', dependencies: { 'discord.js': '^14.17.0' } },
    null,
    2,
  )}\n`,
  '/index.js':
    "import { Client, GatewayIntentBits } from 'discord.js';\nimport { loadCommands } from './src/commands.js';\n\nconst client = new Client({ intents: [GatewayIntentBits.Guilds] });\n\nclient.once('ready', () => {\n  console.log(`[boot] logged in as ${client.user.tag}`);\n});\n\nawait loadCommands(client);\nawait client.login(process.env.BOT_TOKEN);\n",
  '/src/commands.js':
    "import { readdir } from 'node:fs/promises';\n\nexport async function loadCommands(client) {\n  const files = await readdir(new URL('./commands', import.meta.url));\n  client.commands = new Map(files.map((file) => [file.replace('.js', ''), file]));\n}\n",
  '/src/commands/ping.js': "export const run = (interaction) => interaction.reply('Pong!');\n",
  '/config.json': '{\n  "prefix": "!",\n  "color": "#4c6ef5"\n}\n',
  '/.env': 'LOG_LEVEL=info\n',
  '/.gitignore': 'node_modules\n.env\n',
  '/node_modules/discord.js/package.json': '{ "name": "discord.js", "version": "14.17.3" }\n',
};

const GENERIC: Record<string, Buffer | string> = {
  '/start_server.sh':
    '#!/bin/bash\nexport SteamAppId=892970\n./valheim_server.x86_64 -name "$SERVER_NAME" -port 2456\n',
  '/valheim_server.x86_64': Buffer.from('\u007fELF\u0002\u0001\u0001\u0000\u0000\u0000', 'latin1'),
  '/save/adminlist.txt': '// List admin players ID, one per line\n',
  '/save/bannedlist.txt': '// List banned players ID, one per line\n',
  '/save/worlds_local/Midgard.db': Buffer.alloc(4096),
  '/save/worlds_local/Midgard.fwl': Buffer.alloc(64),
};

/** What an installation of the server's egg leaves behind. Existing files are kept. */
export function installFiles(runtime: ServerRuntime) {
  const { features, name } = runtime.egg;
  const minecraft = features.includes('eula');
  const files = minecraft ? MINECRAFT : /node|bot/i.test(name) ? NODE : GENERIC;
  const add = (file: string, content: () => Buffer | string) => {
    if (!runtime.fs.find(file)) runtime.fs.write(file, content());
  };
  for (const [file, content] of Object.entries(files)) add(file, () => content);
  if (!minecraft) return;
  add('/server-icon.png', icon);
  add('/plugins/economy.db', economyDatabase);
  add('/logs/archive.tar.gz', () => {
    const logs = createDirectory();
    logs.children.set('latest.log', createFile(minecraftLog));
    return pack('tar_gz', toArchiveEntries('', logs));
  });
}

/** Spreads the modification times, a server where everything was changed just now looks odd. */
export function ageFiles(runtime: ServerRuntime) {
  let index = 0;
  for (const [, node] of walk(runtime.fs.root)) {
    node.created = Date.now() - 60 * DAY;
    node.modified = Date.now() - ((index++ * 7) % 40) * DAY - (index % 24) * HOUR;
  }
}
