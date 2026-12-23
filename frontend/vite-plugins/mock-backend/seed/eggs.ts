import type { Row } from '../util.ts';

const variable = (name: string, env: string, value: string, rules: string, options: Row = {}): Row => ({
  name,
  description: options.description ?? null,
  env_variable: env,
  default_value: value,
  user_viewable: true,
  user_editable: true,
  rules,
  ...options,
});

const JAVA_IMAGES = {
  'Java 25': 'ghcr.io/pterodactyl/yolks:java_25',
  'Java 21': 'ghcr.io/pterodactyl/yolks:java_21',
  'Java 17': 'ghcr.io/pterodactyl/yolks:java_17',
};

const minecraft = (name: string, description: string, installer: string): Row => ({
  name,
  description,
  author: 'eggs@example.com',
  features: ['eula', 'java_version', 'pid_limit'],
  docker_images: JAVA_IMAGES,
  startup_commands: {
    Default: 'java -Xms128M -XX:MaxRAMPercentage=95.0 -jar {{SERVER_JARFILE}}',
    'Aikars Flags':
      'java -Xms{{SERVER_MEMORY}}M -Xmx{{SERVER_MEMORY}}M -XX:+UseG1GC -XX:+ParallelRefProcEnabled -jar {{SERVER_JARFILE}} --nogui',
  },
  file_denylist: ['server.lock'],
  config: {
    files: {
      'server.properties': {
        parser: 'properties',
        find: { 'server-ip': '0.0.0.0', 'server-port': '{{server.build.default.port}}' },
      },
    },
    startup: { done: [')! For help, type '] },
    stop: 'stop',
  },
  scripts: {
    installation: {
      container: 'ghcr.io/pterodactyl/installers:alpine',
      entrypoint: 'ash',
      script: `#!/bin/ash\nset -e\ncd /mnt/server\n\necho "Downloading ${installer}"\ncurl -fsSLo "\${SERVER_JARFILE}" "\${DL_PATH}"\n`,
    },
  },
  variables: [
    variable('Minecraft Version', 'MINECRAFT_VERSION', '1.21.4', 'nullable|string|max:20', {
      description: 'The version of Minecraft to download. Use "latest" for the newest one.',
      name_translations: { de: 'Minecraft-Version' },
    }),
    variable('Server Jar File', 'SERVER_JARFILE', 'server.jar', 'required|regex:/^([\\w\\d._-]+)(\\.jar)$/', {
      description: 'The name of the jar file the server is started with.',
    }),
    variable('Build Number', 'BUILD_NUMBER', 'latest', 'required|string|max:20'),
    variable('Download Path', 'DL_PATH', '', 'nullable|string', { user_viewable: false, user_editable: false }),
  ],
});

export const PAPER = minecraft(
  'Paper',
  'High performance fork of Spigot that fixes gameplay inconsistencies.',
  'Paper',
);
export const VANILLA = minecraft('Vanilla Minecraft', 'The unmodified server by Mojang.', 'Minecraft');

export const NODE_BOT: Row = {
  name: 'Node.js Bot',
  description: 'Runs any Node.js application from a git repository, for example a Discord bot.',
  author: 'eggs@example.com',
  features: [],
  docker_images: {
    'Node.js 24': 'ghcr.io/parkervcp/yolks:nodejs_24',
    'Node.js 22': 'ghcr.io/parkervcp/yolks:nodejs_22',
  },
  startup: 'if [ -f package.json ]; then npm install --omit=dev; fi; node {{MAIN_FILE}}',
  config: { files: {}, startup: { done: 'listening on' }, stop: '^C' },
  scripts: {
    installation: {
      container: 'node:24-bookworm-slim',
      entrypoint: 'bash',
      script: '#!/bin/bash\ncd /mnt/server\ngit clone "${GIT_ADDRESS}" .\nnpm ci\n',
    },
  },
  variables: [
    variable('Main File', 'MAIN_FILE', 'index.js', 'required|string|max:64'),
    variable('Git Repository', 'GIT_ADDRESS', 'https://github.com/example/bot', 'nullable|url'),
    variable('Bot Token', 'BOT_TOKEN', '', 'nullable|string|max:128', { secret: true }),
    variable('Update On Start', 'AUTO_UPDATE', '1', 'required|boolean'),
    variable('Log Level', 'LOG_LEVEL', 'info', 'required|string|in:debug,info,warn,error'),
  ],
};

export const VALHEIM: Row = {
  name: 'Valheim',
  description: 'A brutal exploration and survival game for 1-10 players inspired by viking culture.',
  author: 'eggs@example.com',
  features: ['steam_disk_space'],
  separate_port: true,
  docker_images: { Default: 'ghcr.io/parkervcp/games:valheim' },
  startup: './valheim_server.x86_64 -name "{{SERVER_NAME}}" -port {{SERVER_PORT}} -world "{{WORLD}}"',
  config: { files: {}, startup: { done: 'Game server connected' }, stop: '^C' },
  scripts: {
    installation: {
      container: 'ghcr.io/parkervcp/installers:debian',
      entrypoint: 'bash',
      script: '#!/bin/bash\n./steamcmd.sh +login anonymous +app_update 896660 +quit\n',
    },
  },
  variables: [
    variable('Server Name', 'SERVER_NAME', 'My Valheim Server', 'required|string|max:60'),
    variable('World', 'WORLD', 'Midgard', 'required|alpha_dash|max:20'),
    variable('Password', 'PASSWORD', 'secret', 'required|string|between:5,20', { secret: true }),
  ],
};
