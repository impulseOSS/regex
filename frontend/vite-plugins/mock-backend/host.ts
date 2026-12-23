import os from 'node:os';
import type { Database } from './db.ts';
import { HttpError } from './http.ts';
import { PANEL_VERSION } from './sources.ts';
import { GIB, type Row, SECOND } from './util.ts';

export const WINGS_VERSION = PANEL_VERSION;
export const AGENT_VERSION = PANEL_VERSION;

const cpuModel = 'AMD EPYC 7763 64-Core Processor';

export const cpu = { name: 'cpu0', brand: cpuModel, vendor_id: 'AuthenticAMD', frequency_mhz: 2450, cpu_count: 16 };

export const memory = (total: number) => ({
  total_bytes: total,
  free_bytes: Math.round(total * 0.46),
  used_bytes: Math.round(total * 0.54),
  used_bytes_process: 96 * 1024 * 1024,
});

export const platform = { architecture: 'x86_64', kernel_version: `6.8.0-mock (${os.platform()})` };

const MIB = GIB / 1024;

/** Load of a machine, slowly moving and with counters that only ever grow. */
export function hostStatistics(host: Row): Row {
  const time = Date.now() / SECOND;
  const phase = Number.parseInt(host.uuid.slice(0, 4), 16);
  const wave = (period: number) => (Math.sin((time + phase) / period) + 1) / 2;
  const seconds = time % 1_000_000;
  const memoryTotal = Math.max(host.memory, 1024) * MIB;
  const diskTotal = Math.max(host.disk, 10_240) * MIB;
  return {
    cpu: { used: Number((14 + wave(17) * 22 + wave(5) * 6).toFixed(2)), threads: cpu.cpu_count, model: cpuModel },
    network: {
      received: Math.round(seconds * 210_000),
      receiving_rate: Math.round(90_000 + wave(9) * 240_000),
      sent: Math.round(seconds * 540_000),
      sending_rate: Math.round(260_000 + wave(11) * 560_000),
    },
    memory: {
      used: Math.round(memoryTotal * (0.42 + wave(61) * 0.12)),
      used_process: 96 * MIB,
      available: Math.round(memoryTotal * (0.58 - wave(61) * 0.12)),
      total: memoryTotal,
    },
    disk: {
      used: Math.round(diskTotal * 0.37),
      available: Math.round(diskTotal * 0.63),
      total: diskTotal,
      read: Math.round(seconds * 180_000),
      reading_rate: Math.round(wave(13) * 900_000),
      written: Math.round(seconds * 320_000),
      writing_rate: Math.round(wave(7) * 1_600_000),
    },
  };
}

// configuration files of nodes and database agents

const LOCKED: Record<'node' | 'agent', string[]> = {
  node: ['uuid', 'token', 'token_id', 'remote', 'system.root_directory', 'system.data', 'docker.socket', 'api.host'],
  agent: ['data_dir', 'log_dir', 'socket_dir', 'database.url', 'docker.socket', 'api.token', 'api.bind'],
};

function defaultConfig(db: Database, kind: 'node' | 'agent', host: Row): Row {
  if (kind === 'agent') {
    return {
      debug: false,
      data_dir: '/var/lib/calagopus-db-agent',
      log_dir: '/var/log/calagopus-db-agent',
      socket_dir: '/run/calagopus-db-agent',
      api: { bind: '0.0.0.0:9090', upload_limit: 1024 },
      docker: { socket: '/var/run/docker.sock', network: { name: 'calagopus_db', interface: '172.19.0.1' } },
    };
  }
  return {
    uuid: host.uuid,
    token_id: host.token.token_id,
    debug: false,
    app_name: db.settings.app.name,
    remote: db.settings.app.url,
    api: {
      host: '0.0.0.0',
      port: 8080,
      ssl: { enabled: false, cert: '', key: '' },
      upload_limit: 100,
      disable_remote_download: false,
    },
    system: {
      root_directory: '/var/lib/pterodactyl',
      data: '/var/lib/pterodactyl/volumes',
      timezone: 'UTC',
      disk_check_interval: 150,
      sftp: { enabled: true, bind_address: '0.0.0.0', bind_port: host.sftp_port, read_only: false },
      crash_detection: { enabled: true, detect_clean_exit_as_crash: true, timeout: 60 },
      backups: { write_limit: 0, read_limit: 0, compression_level: 'best_speed' },
    },
    docker: {
      socket: '/var/run/docker.sock',
      network: { name: 'pterodactyl_nw', interface: '172.18.0.1', dns: ['1.1.1.1', '1.0.0.1'] },
      tmpfs_size: 100,
      container_pid_limit: 512,
    },
  };
}

export function hostConfig(db: Database, kind: 'node' | 'agent', host: Row): Row {
  let config = db.nodeConfigs.get(host.uuid);
  if (!config) db.nodeConfigs.set(host.uuid, (config = defaultConfig(db, kind, host)));
  return { config, locked_paths: LOCKED[kind], secret_paths: [] };
}

const isObject = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Merges a partial configuration, leaving out paths that cannot be changed remotely. Returns those. */
export function updateHostConfig(db: Database, kind: 'node' | 'agent', host: Row, body: Row): string[] {
  const ignored: string[] = [];
  const merge = (target: Row, source: Row, prefix: string) => {
    for (const [key, value] of Object.entries(source)) {
      const path = prefix + key;
      if (LOCKED[kind].includes(path)) {
        if (JSON.stringify(target[key]) !== JSON.stringify(value)) ignored.push(path);
      } else if (isObject(value) && isObject(target[key])) {
        merge(target[key], value, `${path}.`);
      } else {
        target[key] = value;
      }
    }
  };
  merge(hostConfig(db, kind, host).config, body, '');
  return ignored;
}

export const upgradeStatus = (host: Row, latest: string) => ({
  current_version: host.version,
  latest_version: latest,
  update_available: host.version !== latest,
  upgradable: true,
  source: 'calagopus',
});

export function upgrade(host: Row, version: string, latest: string): Row {
  if (!/^v?\d+\.\d+\.\d+/.test(version) && version !== 'latest') throw new HttpError(400, 'invalid version');
  host.version = version === 'latest' ? latest : version.replace(/^v/, '');
  return { applied: true, version: host.version };
}
