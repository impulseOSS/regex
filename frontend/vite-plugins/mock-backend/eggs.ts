import type { Database } from './db.ts';
import { HttpError } from './http.ts';
import { now, omit, pick, type Row, uuid } from './util.ts';

const parse = (value: unknown): any => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const isObject = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Accepts a map, the bare string older eggs use, or a list of values that name themselves. */
const toMap = (value: unknown): Row =>
  Array.isArray(value)
    ? Object.fromEntries(value.map((entry) => [entry, entry]))
    : isObject(value)
      ? value
      : typeof value === 'string'
        ? { Default: value }
        : {};

const SIGNALS: Record<string, string> = { '^C': 'SIGINT', '^^C': 'SIGKILL' };

function parseStop(value: unknown): Row {
  if (isObject(value)) return { type: value.type, value: value.value ?? null };
  if (typeof value !== 'string' || !value) return { type: 'docker_stop', value: null };
  return value in SIGNALS ? { type: 'signal', value: SIGNALS[value] } : { type: 'command', value };
}

const parseFiles = (value: unknown): Row[] =>
  Object.entries(toMap(parse(value) || {})).map(([file, config]) => ({
    file,
    parser: config.parser ?? 'file',
    create_new: config.create_new ?? config.create_file ?? true,
    replace: Array.isArray(config.replace)
      ? config.replace
      : Object.entries(config.find ?? {}).map(([match, replace_with]) => ({
          match,
          insert_new: true,
          update_existing: true,
          if_value: null,
          replace_with,
        })),
  }));

/** Reads an egg file, either the panel's own format or that of a Pterodactyl egg. */
export function parseEgg(file: Row): { egg: Row; variables: Row[] } {
  const { config = {}, scripts = {} } = file;
  const startup = parse(config.startup) || {};
  const installation = scripts.installation ?? {};
  if (typeof file.name !== 'string' || !(file.startup || file.startup_commands)) {
    throw new HttpError(400, 'this is not a valid egg file');
  }

  return {
    egg: {
      author: file.author ?? 'unknown@unknown.com',
      name: file.name,
      description: file.description || null,
      config_files: parseFiles(config.files),
      config_script: {
        container: installation.container || 'ghcr.io/pterodactyl/installers:debian',
        content: (installation.content ?? installation.script ?? '').replaceAll('\r\n', '\n'),
        entrypoint: installation.entrypoint || 'bash',
      },
      config_startup: { done: [startup.done ?? []].flat(), strip_ansi: startup.strip_ansi ?? false },
      config_stop: parseStop(parse(config.stop)),
      config_crash_detection: {
        enabled: null,
        detect_clean_exit_as_crash: null,
        timeout: null,
        clean_exit_codes: null,
        ...config.crash_detection,
      },
      startup_commands: toMap(file.startup_commands ?? file.startup),
      force_outgoing_ip: file.force_outgoing_ip ?? false,
      separate_port: file.separate_port ?? false,
      features: file.features ?? [],
      docker_images: toMap(file.docker_images ?? file.images ?? file.image),
      file_denylist: (Array.isArray(file.file_denylist) ? file.file_denylist : []).filter(Boolean),
    },
    variables: ((file.variables ?? []) as Row[]).map((variable, index) => ({
      name: variable.name,
      name_translations: variable.name_translations ?? {},
      description: variable.description || null,
      description_translations: variable.description_translations ?? {},
      order: variable.order ?? index + 1,
      env_variable: variable.env_variable,
      default_value: variable.default_value == null ? null : String(variable.default_value),
      user_viewable: !!variable.user_viewable,
      user_editable: !!variable.user_editable,
      is_secret: variable.secret ?? false,
      rules: typeof variable.rules === 'string' ? variable.rules.split('|') : (variable.rules ?? []),
    })),
  };
}

export function createEgg(db: Database, nest: string, file: Row, source: Row | null = null, id: string = uuid()): Row {
  const { egg, variables } = parseEgg(file);
  const row = {
    uuid: id,
    nest_uuid: nest,
    egg_repository_egg_uuid: source?.uuid ?? null,
    egg_repository_egg_hash: source?.hash ?? null,
    ...egg,
    created: now(),
  } as Row;
  db.eggs.push(row);
  for (const variable of variables) {
    db.eggVariables.push({ uuid: uuid(), egg_uuid: row.uuid, ...variable, created: now() });
  }
  return row;
}

/** Applies a file to an existing egg, variables are matched by their name in the environment. */
export function updateEgg(db: Database, row: Row, file: Row, source: Row | null = null) {
  const { egg, variables } = parseEgg(file);
  Object.assign(row, egg);
  if (source) Object.assign(row, { egg_repository_egg_uuid: source.uuid, egg_repository_egg_hash: source.hash });

  const existing = db.eggVariables.filter((variable) => variable.egg_uuid === row.uuid);
  db.eggVariables = db.eggVariables.filter((variable) => variable.egg_uuid !== row.uuid);
  for (const variable of variables) {
    const previous = existing.find(({ env_variable }) => env_variable === variable.env_variable);
    db.eggVariables.push({ uuid: uuid(), created: now(), ...previous, egg_uuid: row.uuid, ...variable });
  }
}

export function deleteEgg(db: Database, egg: Row) {
  if (db.servers.some((server) => server.egg_uuid === egg.uuid)) {
    throw new HttpError(409, 'egg has servers, cannot be deleted');
  }
  db.eggs.splice(db.eggs.indexOf(egg), 1);
  db.eggVariables = db.eggVariables.filter((variable) => variable.egg_uuid !== egg.uuid);
  db.unlinkAll(egg.uuid);
}

/** The counterpart of `parseEgg`. */
export const exportEgg = (db: Database, egg: Row): Row => ({
  ...pick(egg, ['uuid', 'name', 'description', 'author']),
  config: {
    files: Object.fromEntries((egg.config_files as Row[]).map(({ file, ...config }) => [file, config])),
    startup: egg.config_startup,
    stop: egg.config_stop,
    crash_detection: egg.config_crash_detection,
  },
  scripts: { installation: egg.config_script },
  ...pick(egg, [
    'startup_commands',
    'force_outgoing_ip',
    'separate_port',
    'features',
    'docker_images',
    'file_denylist',
  ]),
  variables: db.eggVariables
    .filter((variable) => variable.egg_uuid === egg.uuid)
    .sort((a, b) => a.order - b.order)
    .map((variable) => ({
      ...omit(variable, ['uuid', 'egg_uuid', 'is_secret', 'created']),
      secret: variable.is_secret,
    })),
});
