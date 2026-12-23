import fs from 'node:fs';
import path from 'node:path';
import type { Row } from './util.ts';

// Lists that live in the Rust source are read from there instead of being copied, so new permissions and
// email templates show up here on their own. Everything degrades to empty when the sources are missing.
const SHARED = path.resolve(import.meta.dirname, '../../../shared');
const TRANSLATIONS = path.resolve(import.meta.dirname, '../../public/translations');

function readShared(file: string): string {
  try {
    return fs.readFileSync(path.join(SHARED, file), 'utf8');
  } catch {
    console.warn(`[mock-backend] could not read shared/${file}, parts of the panel will be empty`);
    return '';
  }
}

const RUST_STRING = /"((?:[^"\\]|\\.)*)"/g;

const strings = (source: string) =>
  Array.from(source.matchAll(RUST_STRING), ([, value]) => value.replace(/\\(.)/g, '$1'));

export interface Permissions {
  user_permissions: Row;
  server_permissions: Row;
  admin_permissions: Row;
}

export function readPermissions(): Permissions {
  const source = readShared('src/permissions.rs');

  const parse = (name: string): Row => {
    const start = source.indexOf(`static ${name}`);
    if (start === -1) return {};
    const body = source.slice(start, source.indexOf('\n    });', start));

    const groups: Row = {};
    for (const [, key, description, list] of body.matchAll(
      /"([a-z-]+)",\s*PermissionGroup \{\s*description:\s*"((?:[^"\\]|\\.)*)",\s*permissions:\s*IndexMap::from\(\[([\s\S]*?)\]\),/g,
    )) {
      const values = strings(list);
      const permissions: Row = {};
      for (let i = 0; i + 1 < values.length; i += 2) permissions[values[i]] = values[i + 1];
      groups[key] = { description, permissions };
    }
    return groups;
  };

  return {
    user_permissions: parse('BASE_USER_PERMISSIONS'),
    server_permissions: parse('BASE_SERVER_PERMISSIONS'),
    admin_permissions: parse('BASE_ADMIN_PERMISSIONS'),
  };
}

export const flattenPermissions = (map: Row): string[] =>
  Object.entries(map).flatMap(([group, { permissions }]) => Object.keys(permissions).map((key) => `${group}.${key}`));

const ROUTES = path.resolve(import.meta.dirname, '../../../backend/src/routes/api');

/**
 * The server and admin permissions each route always asks for, by `<method> <path>` with parameters written as `:`.
 * The files of the backend are laid out like its urls. Permissions that depend on the request are left to the routes.
 */
export function readRoutePermissions(): Map<string, string[]> {
  const permissions = new Map<string, string[]>();
  let files: string[];
  try {
    files = fs.readdirSync(ROUTES, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.rs'));
  } catch {
    console.warn('[mock-backend] could not read backend/src/routes/api, permissions are only checked roughly');
    return permissions;
  }

  for (const file of files) {
    const source = fs.readFileSync(path.join(ROUTES, file), 'utf8');
    const segments = file
      .replace(/\.rs$/, '')
      .split(path.sep)
      .filter((segment) => segment !== 'mod')
      .map((segment) => (/^_.*_$/.test(segment) ? ':' : segment.replaceAll('_', '-')));
    const handlers = Array.from(source.matchAll(/utoipa::path\(\s*(get|post|put|patch|delete),\s*path = "([^"]*)"/g));
    for (const [index, { 0: _, 1: method, 2: suffix, index: start }] of handlers.entries()) {
      const url = `/api/${segments.join('/')}${suffix.replace(/\{[^}]*\}/g, ':')}`.replace(/\/$/, '');
      const body = source.slice(start, handlers[index + 1]?.index);
      // deeper indented ones are inside a condition
      const always = body.matchAll(/^ {8}permissions\.has_(?:server|admin)_permission\("([^"]+)"\)\?;/gm);
      permissions.set(
        `${method.toUpperCase()} ${url}`,
        Array.from(always, ([, permission]) => permission),
      );
    }
  }
  return permissions;
}

const CREDENTIAL_VARIABLES = ['reset_link', 'verification_link', 'code'];

export function readEmailTemplates(): { templates: Row[]; variables: Row[] } {
  const source = readShared('src/extensions/email_templates/mod.rs');
  const templates: Row[] = [];

  for (const [, identifier, variables, subject, file, enabled] of source.matchAll(
    /EmailTemplate \{\s*identifier: "(\w+)",\s*available_variables: vec!\[([^\]]*)\],\s*default_subject: "([^"]*)",\s*default_content: include_str!\("[./]*mails\/([^"]+)"\),\s*default_enabled: (true|false)/g,
  )) {
    const available = strings(variables);
    templates.push({
      identifier,
      available_variables: [...available, 'settings', 'language'],
      carries_credentials: available.some((name) => CREDENTIAL_VARIABLES.includes(name)),
      default_enabled: enabled === 'true',
      enabled: enabled === 'true',
      default_subject: subject,
      subject: null,
      default_content: readShared(`mails/${file}`),
      content: null,
      previewable: true,
    });
  }

  const languages: Record<string, Row> = {};
  try {
    const directory = path.join(SHARED, 'mails/variables');
    for (const file of fs.readdirSync(directory)) {
      languages[path.basename(file, '.json')] = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
    }
  } catch {
    // reported by readShared above
  }

  const { en = {}, ...translated } = languages;
  const variables: Row[] = [];
  for (const [template, entries] of Object.entries(en)) {
    if (entries === null || typeof entries !== 'object') continue;
    for (const [name, value] of Object.entries(entries as Row)) {
      const translations: Row = {};
      for (const [language, content] of Object.entries(translated)) {
        const translation = content[template]?.[name];
        if (typeof translation === 'string') translations[language] = translation;
      }
      variables.push({
        template_identifier: templates.some(({ identifier }) => identifier === template) ? template : null,
        name,
        system: true,
        default_value: value,
        default_translations: translations,
        value: null,
        value_translations: {},
      });
    }
  }

  return { templates, variables };
}

export function readLanguages(): string[] {
  try {
    return fs
      .readdirSync(TRANSLATIONS)
      .filter((file) => file.endsWith('.json'))
      .map((file) => path.basename(file, '.json'));
  } catch {
    return ['en'];
  }
}

/** The version of the checkout, which is what the panel would report. */
export const PANEL_VERSION = (() => {
  try {
    const manifest = fs.readFileSync(path.join(SHARED, '../Cargo.toml'), 'utf8');
    return /^(?:package\.)?version = "([^"]+)"/m.exec(manifest)?.[1] ?? '1.0.0';
  } catch {
    return '1.0.0';
  }
})();
