import type { Row } from './util.ts';

export interface ConsoleContext {
  server: Row;
  uptime: number;
  port: number;
  players: string[];
}

export interface ConsoleProfile {
  /** Lines printed while starting, the last one marks the server as running. */
  boot: (context: ConsoleContext) => string[];
  shutdown: () => string[];
  idle: (context: ConsoleContext) => string | null;
  /** The reply to a command, or null when the process does not know it. */
  command: (command: string, context: ConsoleContext) => string[] | null;
  stopCommand: string;
}

const NAMES = ['Steve', 'Alex', 'Herobrine', 'Notch', 'jeb_', 'Dinnerbone', 'Technoblade', 'Dream'];

const clock = () => new Date().toISOString().slice(11, 19);
const info = (message: string, thread = 'Server thread') =>
  `\u001b[90m[${clock()} ${thread}/\u001b[32mINFO\u001b[90m]:\u001b[0m ${message}`;
const warn = (message: string, thread = 'Server thread') =>
  `\u001b[90m[${clock()} ${thread}/\u001b[33mWARN\u001b[90m]:\u001b[0m \u001b[33m${message}\u001b[0m`;
const random = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

const minecraft: ConsoleProfile = {
  stopCommand: 'stop',
  boot: ({ server, port }) => [
    `openjdk version "21.0.5" 2024-10-15 LTS`,
    `OpenJDK Runtime Environment Temurin-21.0.5+11 (build 21.0.5+11-LTS)`,
    info(`Starting minecraft server version ${server.variables.MINECRAFT_VERSION ?? '1.21.4'}`),
    info('Loading properties'),
    info('This server is running Paper version 1.21.4-DEV (mock)'),
    info('Default game type: SURVIVAL'),
    info(`Starting Minecraft server on 0.0.0.0:${port}`),
    info('Preparing level "world"'),
    info('Preparing start region for dimension minecraft:overworld'),
    info('Preparing spawn area: 37%'),
    warn('Whitelist is disabled, everyone can join'),
    info('Preparing spawn area: 84%'),
    info('Time elapsed: 2113 ms'),
    info('Done (6.482s)! For help, type "help"'),
  ],
  shutdown: () => [
    info('Stopping the server'),
    info('Stopping server'),
    info('Saving players'),
    info('Saving worlds'),
    info("Saving chunks for level 'ServerLevel[world]'/minecraft:overworld"),
    info('ThreadedAnvilChunkStorage: All dimensions are saved'),
  ],
  idle: (context) => {
    const { players } = context;
    const roll = Math.random();
    const offline = NAMES.filter((name) => !players.includes(name));
    if (roll < 0.35 && offline.length > 0 && players.length < 6) {
      const player = random(offline);
      players.push(player);
      return info(`\u001b[33m${player} joined the game\u001b[0m`);
    }
    if (players.length === 0) return null;
    const player = random(players);
    if (roll < 0.5) {
      players.splice(players.indexOf(player), 1);
      return info(`\u001b[33m${player} left the game\u001b[0m`);
    }
    if (roll < 0.85) {
      const line = random(['anyone at spawn?', 'nice base', 'brb', 'who took my diamonds', 'gg', 'lag?']);
      return info(`<${player}> ${line}`, 'Async Chat Thread - #0');
    }
    return info(
      `${player} has made the advancement \u001b[32m[${random(['Stone Age', 'Diamonds!', 'Hot Stuff'])}]\u001b[0m`,
    );
  },
  command: (input, { players, server }) => {
    const [name, ...args] = input.replace(/^\//, '').split(/\s+/);
    switch (name.toLowerCase()) {
      case 'help':
        return ['help, list, say, tps, version, kick, op, time, seed, save-all, stop'].map((line) => info(line));
      case 'list':
        return [info(`There are ${players.length} of a max of 20 players online: ${players.join(', ')}`)];
      case 'say':
        return [info(`[Server] ${args.join(' ')}`)];
      case 'tps':
        return [info('TPS from last 1m, 5m, 15m: \u001b[32m20.0, 20.0, 19.98\u001b[0m')];
      case 'version':
        return [info(`This server is running Paper ${server.variables.MINECRAFT_VERSION ?? '1.21.4'} (mock)`)];
      case 'kick': {
        const index = players.indexOf(args[0]);
        if (index === -1) return [info('\u001b[31mNo player was found\u001b[0m')];
        players.splice(index, 1);
        return [info(`Kicked ${args[0]}: ${args.slice(1).join(' ') || 'Kicked by an operator'}`)];
      }
      case 'op':
        return [
          info(args[0] ? `Made ${args[0]} a server operator` : '\u001b[31mUnknown or incomplete command\u001b[0m'),
        ];
      case 'time':
        return [info('The time is 6000')];
      case 'seed':
        return [info('Seed: [\u001b[32m-4172144997902289642\u001b[0m]')];
      case 'save-all':
        return [info('Saving the game (this may take a moment!)'), info('Saved the game')];
      default:
        return null;
    }
  },
};

const node: ConsoleProfile = {
  stopCommand: '^C',
  boot: ({ port }) => [
    'npm warn config production Use `--omit=dev` instead.',
    '',
    'added 184 packages, and audited 185 packages in 3s',
    'found \u001b[32m\u001b[1m0\u001b[22m\u001b[39m vulnerabilities',
    '',
    '> bot@1.4.0 start',
    '> node index.js',
    '',
    '[boot] loading 23 commands',
    '[boot] connected to gateway',
    `[http] listening on 0.0.0.0:${port}`,
  ],
  shutdown: () => ['[boot] received SIGINT, closing connections', '[boot] bye'],
  idle: () => {
    const status = random([200, 200, 200, 204, 304, 404]);
    const color = status >= 400 ? 33 : 32;
    const route = random(['/health', '/api/guilds', '/api/commands', '/metrics']);
    return `[http] GET ${route} \u001b[${color}m${status}\u001b[0m ${Math.ceil(Math.random() * 40)}ms`;
  },
  command: (input) => [`> ${input}`],
};

const generic: ConsoleProfile = {
  stopCommand: '^C',
  boot: ({ port }) => ['Loading configuration...', 'Loading modules...', `Listening on port ${port}`, 'Server started'],
  shutdown: () => ['Shutting down...', 'Goodbye'],
  idle: ({ uptime }) => `heartbeat ok, up for ${Math.floor(uptime / 1000)}s`,
  command: (input) => [`> ${input}`],
};

export function consoleProfile(egg: Row): ConsoleProfile {
  if (egg.features.includes('eula')) return minecraft;
  return /node|bot/i.test(egg.name) ? node : generic;
}
