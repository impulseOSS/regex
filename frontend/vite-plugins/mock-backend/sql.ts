import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Row } from './util.ts';
import { HttpError } from './http.ts';

// Tenant databases are in-memory SQLite databases, whatever type the panel shows for them.

const MYSQL_TYPES =
  'tinyint smallint mediumint int integer bigint decimal numeric float double bit bool boolean char varchar tinytext text mediumtext longtext binary varbinary tinyblob blob mediumblob longblob date datetime timestamp time year json'.split(
    ' ',
  );
const POSTGRES_TYPES = [
  ...'smallint int2 integer int int4 bigint int8 decimal numeric real float4 float8 boolean bool char character varchar text bytea uuid json jsonb xml date time timetz timestamp timestamptz inet cidr macaddr macaddr8'.split(
    ' ',
  ),
  'double precision',
  'character varying',
  'timestamp with time zone',
];

const MAX_VALUE = 64 * 1024;
const BINARY_TYPE = /blob|binary|bytea/i;

export const columnTypes = (type: string) => (type === 'postgres' ? POSTGRES_TYPES : MYSQL_TYPES);

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;
const literal = (value: unknown): string => {
  if (value === null) return 'NULL';
  if (value instanceof Uint8Array) return `X'${Buffer.from(value).toString('hex')}'`;
  return typeof value === 'string' ? `'${value.replaceAll("'", "''")}'` : String(value);
};

function attempt<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, error instanceof Error ? error.message : String(error));
  }
}

export function openDatabase(sql = '', file = ':memory:'): DatabaseSync {
  const db = new DatabaseSync(file);
  db.function('now', () => new Date().toISOString().slice(0, 19).replace('T', ' '));
  db.function('version', () => '11.8.3-mock');
  db.exec(sql);
  return db;
}

/** Splits a script into statements, leaving semicolons in strings, comments and trigger bodies alone. */
export function splitStatements(script: string): string[] {
  const statements: string[] = [];
  let current = '';
  const flush = () => {
    if (current.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '').trim()) statements.push(current.trim());
    current = '';
  };

  for (const [part] of script.matchAll(
    /'(?:[^']|'')*'|"(?:[^"]|"")*"|`(?:[^`]|``)*`|--[^\n]*|\/\*[\s\S]*?\*\/|;|[^'"`;/-]+|[\s\S]/g,
  )) {
    const inTrigger = /^\s*create\s+(temp\s+)?trigger\b/i.test(current) && !/\bend\s*$/i.test(current);
    if (part === ';' && !inTrigger) flush();
    else current += part;
  }
  flush();
  return statements;
}

/** The first statement of the text. Tenants only ever get their own database, not the files of this machine. */
function prepare(db: DatabaseSync, sql: string) {
  const [, command] = /^(?:\s|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*(\w*)/.exec(sql)!;
  if (/^(attach|detach|vacuum)$/i.test(command)) throw new HttpError(400, `${command.toUpperCase()} is not available`);
  return db.prepare(sql);
}

function renderValue(value: unknown): Row {
  if (value === null || value === undefined) return { type: 'null' };
  if (value instanceof Uint8Array) {
    return {
      type: 'binary',
      value: Buffer.from(value.subarray(0, MAX_VALUE)).toString('hex'),
      truncated: value.length > MAX_VALUE,
    };
  }
  const text = String(value);
  return { type: 'text', value: text.slice(0, MAX_VALUE), truncated: text.length > MAX_VALUE };
}

function runStatement(db: DatabaseSync, sql: string, limit: number, values: SQLInputValue[] = []): Row {
  const statement = prepare(db, sql);
  statement.setReadBigInts(true);
  const columns = statement.columns();
  if (columns.length === 0) {
    // what `run` reports is left over from an earlier statement when this one changes no rows
    const total = () => (db.prepare('SELECT total_changes() AS total').get() as Row).total as number;
    const before = total();
    statement.run(...values);
    return { columns: [], rows: [], rows_affected: total() - before, truncated: false };
  }

  statement.setReturnArrays(true);
  const rows: Row[][] = [];
  let truncated = false;
  for (const row of statement.iterate(...values) as Iterable<unknown>) {
    if (rows.length >= limit) {
      truncated = true;
      break;
    }
    rows.push((row as unknown[]).map(renderValue));
  }

  return {
    columns: columns.map(({ name, type }, index) => ({
      name,
      type_name: type ?? 'TEXT',
      binary: BINARY_TYPE.test(type ?? '') || rows.some((row) => row[index].type === 'binary'),
    })),
    rows,
    rows_affected: 0,
    truncated,
  };
}

/** The most common MySQL introspection statements, so habitual queries work. */
function translate(statement: string): string {
  const describe = /^(?:describe|desc|show\s+columns\s+from)\s+[`"]?(\w+)[`"]?$/i.exec(statement);
  if (describe) {
    return `SELECT name AS "Field", type AS "Type", CASE "notnull" WHEN 0 THEN 'YES' ELSE 'NO' END AS "Null", CASE pk WHEN 0 THEN '' ELSE 'PRI' END AS "Key", dflt_value AS "Default" FROM pragma_table_info('${describe[1]}')`;
  }
  if (/^(show\s+tables|\\dt)$/i.test(statement)) {
    return "SELECT name AS \"Tables\" FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY name";
  }
  return statement;
}

export function query(db: DatabaseSync, script: string, limit: number, readOnly: boolean): Row[] {
  return attempt(() => {
    const statements = splitStatements(script);
    if (statements.length === 0) throw new HttpError(400, 'query is empty');

    db.exec(`PRAGMA query_only = ${readOnly ? 1 : 0}`);
    try {
      return statements.map((statement) => runStatement(db, translate(statement), limit));
    } finally {
      db.exec('PRAGMA query_only = 0');
    }
  });
}

function tables(db: DatabaseSync): Row[] {
  return db
    .prepare(
      "SELECT name, type, sql FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite!_%' ESCAPE '!' ORDER BY name",
    )
    .all() as Row[];
}

export function schema(db: DatabaseSync, type: string): Row {
  return attempt(() => ({
    tables: tables(db).map((table) => ({
      schema: type === 'postgres' ? 'public' : null,
      name: table.name,
      view: table.type === 'view',
      row_estimate:
        table.type === 'view'
          ? null
          : ((db.prepare(`SELECT count(*) AS count FROM ${quote(table.name)}`).get() as Row).count as number),
      columns: (db.prepare(`PRAGMA table_xinfo(${quote(table.name)})`).all() as Row[]).map((column) => {
        const values = new RegExp(
          `${column.name}["\`]?\\s+[^,]*CHECK\\s*\\(\\s*["\`]?${column.name}["\`]?\\s+IN\\s*\\(([^)]*)\\)`,
          'i',
        ).exec(table.sql ?? '');
        return {
          name: column.name,
          type_name: column.type || 'TEXT',
          nullable: !column.notnull && !column.pk,
          default: column.dflt_value,
          primary_key: column.pk > 0,
          auto_increment: column.pk === 1 && /^integer$/i.test(column.type) && /autoincrement/i.test(table.sql ?? ''),
          generated: column.hidden > 1,
          binary: BINARY_TYPE.test(column.type),
          enum_values: values ? Array.from(values[1].matchAll(/'([^']*)'/g), ([, value]) => value) : null,
          set_values: null,
        };
      }),
    })),
    truncated: false,
  }));
}

function columnsOf(db: DatabaseSync, table: string): Row[] {
  const columns = db.prepare(`PRAGMA table_xinfo(${quote(table)})`).all() as Row[];
  if (columns.length === 0) throw new HttpError(404, 'table not found');
  return columns;
}

const parameter = (columns: Row[], { column, value }: Row): SQLInputValue => {
  const definition = columns.find(({ name }) => name === column);
  if (!definition) throw new HttpError(400, `unknown column ${column}`);
  return value !== null && BINARY_TYPE.test(definition.type) ? Buffer.from(value, 'hex') : value;
};

const COMPARISONS: Record<string, string> = { eq: '=', ne: '<>', lt: '<', lte: '<=', gt: '>', gte: '>=' };

export function browse(db: DatabaseSync, body: Row): Row {
  return attempt(() => {
    const columns = columnsOf(db, body.table);
    const values: SQLInputValue[] = [];
    const conditions = (body.filters as Row[]).map((filter) => {
      const column = quote(filter.column);
      if (filter.operator === 'is_null') return `${column} IS NULL`;
      if (filter.operator === 'not_null') return `${column} IS NOT NULL`;

      if (filter.operator in COMPARISONS) {
        values.push(parameter(columns, filter));
        return `${column} ${COMPARISONS[filter.operator]} ?`;
      }
      const escaped = String(filter.value ?? '').replace(/[!%_]/g, '!$&');
      const [before, after] = { starts_with: ['', '%'], ends_with: ['%', ''] }[filter.operator as string] ?? ['%', '%'];
      values.push(`${before}${escaped}${after}`);
      return `${column} LIKE ? ESCAPE '!'`;
    });

    const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
    const order = body.order_by ? ` ORDER BY ${quote(body.order_by)} ${body.descending ? 'DESC' : 'ASC'}` : '';
    const sql = `SELECT * FROM ${quote(body.table)}${where}${order} LIMIT ${Number(body.limit)} OFFSET ${Number(body.offset)}`;
    return runStatement(db, sql, body.limit, values);
  });
}

function transaction(db: DatabaseSync, run: () => number): number {
  return attempt(() => {
    db.exec('BEGIN');
    try {
      const affected = run();
      db.exec('COMMIT');
      return affected;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
}

export function insertRows(db: DatabaseSync, { table, rows }: Row): number {
  return transaction(db, () => {
    const columns = columnsOf(db, table);
    for (const { values } of rows as Row[]) {
      if (values.length === 0) {
        db.exec(`INSERT INTO ${quote(table)} DEFAULT VALUES`);
        continue;
      }
      const names = values.map(({ column }: Row) => quote(column)).join(', ');
      const marks = values.map(() => '?').join(', ');
      db.prepare(`INSERT INTO ${quote(table)} (${names}) VALUES (${marks})`).run(
        ...values.map((value: Row) => parameter(columns, value)),
      );
    }
    return rows.length;
  });
}

const keyCondition = (keys: Row[]) => {
  if (keys.length === 0) throw new HttpError(400, 'at least one key is required');
  return keys.map(({ column }) => `${quote(column)} IS ?`).join(' AND ');
};

export function updateRows(db: DatabaseSync, { table, rows }: Row): number {
  return transaction(db, () => {
    const columns = columnsOf(db, table);
    let affected = 0;
    for (const { keys, values } of rows as Row[]) {
      const assignments = values.map(({ column }: Row) => `${quote(column)} = ?`).join(', ');
      const { changes } = db
        .prepare(`UPDATE ${quote(table)} SET ${assignments} WHERE ${keyCondition(keys)}`)
        .run(...[...values, ...keys].map((value: Row) => parameter(columns, value)));
      affected += Number(changes);
    }
    return affected;
  });
}

export function deleteRows(db: DatabaseSync, { table, rows }: Row): number {
  return transaction(db, () => {
    const columns = columnsOf(db, table);
    let affected = 0;
    for (const { keys } of rows as Row[]) {
      const { changes } = db
        .prepare(`DELETE FROM ${quote(table)} WHERE ${keyCondition(keys)}`)
        .run(...keys.map((value: Row) => parameter(columns, value)));
      affected += Number(changes);
    }
    return affected;
  });
}

function assertType(type: string) {
  if (!/^[\w ]+(\([^();]*\))?[\w ]*$/.test(type)) throw new HttpError(400, 'invalid column type');
}

export function createTable(db: DatabaseSync, { table, columns }: Row) {
  attempt(() => {
    const keys = (columns as Row[]).filter((column) => column.primary_key);
    const definitions = (columns as Row[]).map((column) => {
      assertType(column.type);
      if (column.auto_increment && keys.length === 1 && column.primary_key) {
        return `${quote(column.name)} INTEGER PRIMARY KEY AUTOINCREMENT`;
      }
      return `${quote(column.name)} ${column.type}${column.nullable && !column.primary_key ? '' : ' NOT NULL'}`;
    });
    if (keys.length > 0 && !(keys.length === 1 && keys[0].auto_increment)) {
      definitions.push(`PRIMARY KEY (${keys.map(({ name }) => quote(name)).join(', ')})`);
    }
    db.exec(`CREATE TABLE ${quote(table)} (${definitions.join(', ')})`);
  });
}

export function createColumn(db: DatabaseSync, { table, column }: Row) {
  attempt(() => {
    assertType(column.type);
    if (column.primary_key) throw new HttpError(400, 'cannot add a primary key column to an existing table');
    // existing rows need a value for a column that cannot be null
    const constraint = column.nullable
      ? ''
      : ` NOT NULL DEFAULT ${/int|num|dec|real|float|double/i.test(column.type) ? 0 : "''"}`;
    db.exec(`ALTER TABLE ${quote(table)} ADD COLUMN ${quote(column.name)} ${column.type}${constraint}`);
  });
}

export const renameTable = (db: DatabaseSync, { table, name }: Row) =>
  attempt(() => db.exec(`ALTER TABLE ${quote(table)} RENAME TO ${quote(name)}`));

export const deleteTable = (db: DatabaseSync, { table }: Row) =>
  attempt(() => {
    const view = tables(db).some((entry) => entry.name === table && entry.type === 'view');
    db.exec(`DROP ${view ? 'VIEW' : 'TABLE'} ${quote(table)}`);
  });

export const renameColumn = (db: DatabaseSync, { table, column, name }: Row) =>
  attempt(() => db.exec(`ALTER TABLE ${quote(table)} RENAME COLUMN ${quote(column)} TO ${quote(name)}`));

export const deleteColumn = (db: DatabaseSync, { table, column }: Row) =>
  attempt(() => db.exec(`ALTER TABLE ${quote(table)} DROP COLUMN ${quote(column)}`));

export function databaseSize(db: DatabaseSync): number {
  const { page_count } = db.prepare('PRAGMA page_count').get() as Row;
  const { page_size } = db.prepare('PRAGMA page_size').get() as Row;
  return page_count * page_size;
}

export function dump(db: DatabaseSync): string {
  const lines: string[] = [];
  const objects = tables(db);
  for (const table of objects.filter(({ type }) => type === 'table')) {
    lines.push(`${table.sql};`);
    const statement = db.prepare(`SELECT * FROM ${quote(table.name)}`);
    statement.setReadBigInts(true);
    statement.setReturnArrays(true);
    for (const row of statement.all() as unknown as unknown[][]) {
      lines.push(`INSERT INTO ${quote(table.name)} VALUES (${row.map(literal).join(', ')});`);
    }
    lines.push('');
  }
  lines.push(...objects.filter(({ type }) => type === 'view').map(({ sql }) => `${sql};`));
  return `${lines.join('\n').trimEnd()}\n`;
}

export function clear(db: DatabaseSync) {
  for (const { type, name } of tables(db)) db.exec(`DROP ${type === 'view' ? 'VIEW' : 'TABLE'} ${quote(name)}`);
}

/** Runs a dump against the database, all or nothing. */
export function load(db: DatabaseSync, sql: string, wipe: boolean) {
  transaction(db, () => {
    if (wipe) clear(db);
    for (const statement of splitStatements(sql)) prepare(db, statement).run();
    return 0;
  });
}

/** Opens a SQLite file held in memory. Returns the results and the file's new content. */
export function withDatabaseFile<T>(content: Buffer, run: (db: DatabaseSync) => T): { result: T; content: Buffer } {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mock-backend-'));
  const file = path.join(directory, 'database.sqlite');
  try {
    fs.writeFileSync(file, content);
    const db = openDatabase('', file);
    let result: T;
    try {
      result = run(db);
    } finally {
      db.close();
    }
    return { result, content: fs.readFileSync(file) };
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
