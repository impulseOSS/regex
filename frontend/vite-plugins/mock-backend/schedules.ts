import type { ServerRuntime } from './runtime.ts';
import { pack } from './archive.ts';
import { cronMatches, weekMatches } from './cron.ts';
import { HttpError, notFound } from './http.ts';
import { fileNameOf, pulledContent } from './pull.ts';
import { wait } from './runtime.ts';
import { background, now, type Row } from './util.ts';
import { copyNode, normalize, toArchiveEntries } from './vfs.ts';

interface Run {
  step: string | null;
  errors: Record<string, string>;
  aborted: boolean;
}

class Exit {
  readonly successful: boolean;
  constructor(successful: boolean) {
    this.successful = successful;
  }
}

const COMPARATORS: Record<string, (a: number, b: number) => boolean> = {
  smaller_than: (a, b) => a < b,
  smaller_than_or_equals: (a, b) => a <= b,
  equal: (a, b) => a === b,
  greater_than: (a, b) => a > b,
  greater_than_or_equals: (a, b) => a >= b,
};

/** Evaluates the triggers of a server's schedules and executes their steps. */
export class ScheduleRunner {
  readonly runs = new Map<string, Run>();

  readonly #runtime: ServerRuntime;
  readonly #lineListeners = new Set<(line: string) => void>();
  /** When a resource usage trigger started to hold, by trigger. A fired trigger waits for the usage to drop. */
  readonly #holding = new WeakMap<Row, { since: number; fired: boolean }>();
  #lastSecond = 0;

  constructor(runtime: ServerRuntime) {
    this.#runtime = runtime;
  }

  get #schedules(): Row[] {
    const { db, server } = this.#runtime;
    return db.schedules.filter((schedule) => schedule.server_uuid === server.uuid && schedule.enabled);
  }

  fire(type: string, matches: (trigger: Row) => boolean) {
    for (const schedule of this.#schedules) {
      if ((schedule.triggers as Row[]).some((trigger) => trigger.type === type && matches(trigger))) {
        this.start(schedule);
      }
    }
  }

  consoleLine(line: string) {
    for (const listener of this.#lineListeners) listener(line);
    for (const schedule of this.#schedules) {
      const trigger = (schedule.triggers as Row[]).find(
        (entry) => entry.type === 'console_line' && contains(line, entry.contains, entry.case_insensitive),
      );
      if (trigger) {
        this.start(schedule, false, trigger.output_into ? { [trigger.output_into.variable]: line } : {});
      }
    }
  }

  tick() {
    const second = Math.floor(Date.now() / 1000);
    if (second === this.#lastSecond) return;
    this.#lastSecond = second;

    const date = new Date(second * 1000);
    const timezone = this.#runtime.server.timezone ?? 'UTC';
    this.fire(
      'cron',
      ({ schedule, week_interval, week_anchor }) =>
        cronMatches(schedule, date, timezone) && weekMatches(date, week_interval, week_anchor),
    );
    this.fire('resource_usage', (trigger) => {
      if (!this.#usage(trigger)) {
        this.#holding.delete(trigger);
        return false;
      }
      const holding = this.#holding.get(trigger) ?? { since: Date.now(), fired: false };
      this.#holding.set(trigger, holding);
      if (holding.fired || Date.now() - holding.since < trigger.for_seconds * 1000) return false;
      holding.fired = true;
      return true;
    });
  }

  status(schedule: Row): Row {
    const run = this.runs.get(schedule.uuid);
    return { running: !!run, step: run?.step ?? null, errors: run?.errors ?? {} };
  }

  abort(schedule: Row) {
    const run = this.runs.get(schedule.uuid);
    if (!run) throw new HttpError(409, 'schedule is not running');
    run.aborted = true;
  }

  abortAll() {
    for (const run of this.runs.values()) run.aborted = true;
  }

  start(schedule: Row, skipCondition = false, variables: Record<string, string> = {}) {
    if (this.runs.has(schedule.uuid)) return;
    if (!skipCondition && !this.#condition(schedule.condition, variables)) return;

    const run: Run = { step: null, errors: {}, aborted: false };
    this.runs.set(schedule.uuid, run);
    background(this.#execute(schedule, run, variables));
  }

  async #execute(schedule: Row, run: Run, variables: Record<string, string>) {
    const { db } = this.#runtime;
    const steps = db.scheduleSteps
      .filter((step) => step.schedule_uuid === schedule.uuid)
      .sort((a, b) => a.order - b.order);
    for (const step of steps) step.error = null;
    await wait(30);
    this.#runtime.broadcast('schedule started', [schedule.uuid]);

    let successful = true;
    // one entry per open `if`, `active` is the branch being run and `done` whether one already ran
    const branches: { active: boolean; done: boolean; enabled: boolean }[] = [];
    const enabled = () => branches.every(({ active }) => active);

    for (const step of steps) {
      if (run.aborted) break;
      const { action } = step;
      if (action.type === 'if') {
        const outer = enabled();
        const active = outer && this.#condition(action.condition, variables);
        branches.push({ active, done: active, enabled: outer });
        continue;
      }
      const branch = branches.at(-1);
      if (action.type === 'else_if' || action.type === 'else') {
        if (branch) {
          branch.active =
            branch.enabled && !branch.done && (action.type === 'else' || this.#condition(action.condition, variables));
          branch.done ||= branch.active;
        }
        continue;
      }
      if (action.type === 'end_if') {
        branches.pop();
        continue;
      }
      if (!enabled()) continue;

      run.step = step.uuid;
      this.#runtime.broadcast('schedule step status', [schedule.uuid, step.uuid]);
      await wait(250);
      try {
        await this.#step(action, run, variables);
      } catch (error) {
        if (error instanceof Exit) {
          successful = error.successful;
          break;
        }
        const message = error instanceof Error ? error.message : String(error);
        step.error = message;
        run.errors[step.uuid] = message;
        this.#runtime.broadcast('schedule step error', [schedule.uuid, step.uuid, message]);
        if (!action.ignore_failure) {
          successful = false;
          break;
        }
      }
    }
    if (run.aborted) successful = false;

    const finished = now();
    schedule[successful ? 'last_run' : 'last_failure'] = finished;
    this.runs.delete(schedule.uuid);
    this.#runtime.broadcast('schedule completed', [schedule.uuid, String(successful), finished]);
    this.fire(
      'schedule_completion',
      (trigger) => trigger.schedule === schedule.uuid && trigger.successful === successful,
    );
  }

  #usage({ metric, comparator, value, percentage }: Row): boolean {
    const stats = this.#runtime.stats();
    const { limits } = this.#runtime.server;
    const [used, limit] = {
      cpu: [stats.cpu_absolute, stats.cpu_limit_absolute],
      memory: [stats.memory_bytes, stats.memory_limit_bytes],
      disk: [stats.disk_bytes, limits.disk * 1024 * 1024],
    }[metric as 'cpu' | 'memory' | 'disk'];
    if (percentage && !limit) return false;
    return COMPARATORS[comparator](percentage ? (used / limit) * 100 : used, value);
  }

  #condition(condition: Row, variables: Record<string, string>): boolean {
    const variable = condition.variable ? variables[condition.variable.variable] : undefined;
    const value = (key: string) => resolve(condition[key], variables);
    switch (condition.type) {
      case 'and':
        return condition.conditions.every((entry: Row) => this.#condition(entry, variables));
      case 'or':
        return condition.conditions.some((entry: Row) => this.#condition(entry, variables));
      case 'not':
        return !this.#condition(condition.condition, variables);
      case 'server_state':
        return this.#runtime.state === condition.state;
      case 'uptime':
        return COMPARATORS[condition.comparator](this.#runtime.uptime, condition.value);
      case 'resource_usage':
        return this.#usage(condition);
      case 'file_exists':
        return this.#runtime.fs.find(condition.file) !== null;
      case 'variable_exists':
        return variable !== undefined;
      case 'variable_equals':
        return variable === value('equals');
      case 'variable_contains':
        return variable?.includes(value('contains')) ?? false;
      case 'variable_starts_with':
        return variable?.startsWith(value('starts_with')) ?? false;
      case 'variable_ends_with':
        return variable?.endsWith(value('ends_with')) ?? false;
      default:
        return true;
    }
  }

  async #poll(run: Run, timeout: number, done: () => boolean, failure: string) {
    const deadline = Date.now() + timeout;
    while (!done()) {
      if (run.aborted) throw new Error('schedule was aborted');
      if (Date.now() > deadline) throw new Error(failure);
      await wait(100);
    }
  }

  #backup(selector: Row, variables: Record<string, string>, kind: string, instance?: string | null): Row {
    const { db, server } = this.#runtime;
    const backups = db.backups
      .filter(
        (backup) =>
          backup.server_uuid === server.uuid &&
          backup.kind === kind &&
          backup.is_successful &&
          (!instance || backup.database_instance_uuid === instance) &&
          (selector.backup_group_uuid === undefined || backup.backup_group_uuid === selector.backup_group_uuid),
      )
      .sort((a, b) => a.created.localeCompare(b.created));
    const oldest = (list: Row[], first: boolean) => (first ? list[0] : list.at(-1));
    const backup = {
      latest: () => oldest(backups, false),
      oldest: () => oldest(backups, true),
      uuid: () => backups.find((entry) => entry.uuid === resolve(selector.uuid, variables)),
      name: () =>
        oldest(
          backups.filter((entry) => entry.name === resolve(selector.name, variables)),
          !!selector.oldest,
        ),
    }[selector.mode as 'latest' | 'oldest' | 'uuid' | 'name']();
    if (!backup) throw notFound('backup');
    return backup;
  }

  async #step(action: Row, run: Run, variables: Record<string, string>) {
    const runtime = this.#runtime;
    const { fs, server } = runtime;
    const value = (key: string) => resolve(action[key], variables);
    const output = (key: string, content: string) => {
      if (action[key]) variables[action[key].variable] = content;
    };
    const at = (key: string) => normalize(value('root'), typeof action[key] === 'string' ? action[key] : value(key));

    switch (action.type) {
      case 'sleep': {
        const until = Date.now() + action.duration;
        return this.#poll(run, action.duration + 1000, () => Date.now() >= until, 'timed out');
      }
      case 'ensure':
        if (!this.#condition(action.condition, variables)) throw new Exit(false);
        return;
      case 'exit':
        throw new Exit(action.successful);
      case 'wait_for_state':
        return this.#poll(run, action.timeout, () => runtime.state === action.state, 'timed out waiting for state');
      case 'format':
        output(
          'output_into',
          action.format.replace(
            /\{\{?\s*([^{}]+?)\s*\}?\}/g,
            (match: string, name: string) => variables[name] ?? match,
          ),
        );
        return;
      case 'match_regex': {
        const match = new RegExp(action.regex).exec(value('input'));
        if (!match) throw new Error('regex did not match');
        (action.output_into as (Row | null)[]).forEach((target, index) => {
          if (target) variables[target.variable] = match[index] ?? '';
        });
        return;
      }
      case 'wait_for_console_line': {
        let found: string | null = null;
        const listener = (line: string) => {
          if (contains(line, value('contains'), action.case_insensitive)) found ??= line;
        };
        this.#lineListeners.add(listener);
        try {
          await this.#poll(run, action.timeout, () => found !== null, 'timed out waiting for console line');
        } finally {
          this.#lineListeners.delete(listener);
        }
        output('output_into', found ?? '');
        return;
      }
      case 'send_power':
        return runtime.power(action.action);
      case 'send_command':
        return runtime.command(value('command'));
      case 'create_backup':
      case 'create_database_backup': {
        const { backup, done } = runtime.backup({
          name: action.name === null ? null : value('name'),
          ignored_files: action.ignored_files,
          backup_group_uuid: action.backup_group_uuid,
          database_instance_uuid: action.database_instance_uuid,
        });
        output('output_into', backup.uuid);
        if (action.foreground && !(await done)) throw new Error('backup failed');
        return;
      }
      case 'restore_backup':
        if (!(await runtime.restoreBackup(this.#backup(action.backup, variables, 'server'), action))) {
          throw new Error('backup could not be restored');
        }
        return;
      case 'restore_database_backup':
        await runtime.restoreBackup(
          this.#backup(action.backup, variables, 'database_instance', action.source_database_instance_uuid),
          action,
        );
        return;
      case 'delete_backup':
        return runtime.deleteBackup(this.#backup(action.backup, variables, 'server'));
      case 'delete_database_backup':
        return runtime.deleteBackup(
          this.#backup(action.backup, variables, 'database_instance', action.database_instance_uuid),
        );
      case 'move_backup':
      case 'move_database_backup': {
        const kind = action.type === 'move_backup' ? 'server' : 'database_instance';
        this.#backup(action.backup, variables, kind, action.database_instance_uuid).backup_group_uuid =
          action.backup_group_uuid ?? null;
        return;
      }
      case 'create_directory':
        fs.mkdir(at('name'));
        return;
      case 'write_file': {
        const file = value('file');
        const existing = action.append ? fs.find(file) : null;
        runtime.writeFile(file, (existing?.content.toString() ?? '') + value('content'), null);
        return;
      }
      case 'copy_file': {
        const node = fs.find(value('file'));
        if (!node) throw notFound('file');
        fs.put(value('destination'), copyNode(node));
        return;
      }
      case 'delete_files':
        for (const file of action.files) runtime.remove(normalize(value('root'), file), !action.trash);
        return;
      case 'rename_files':
        for (const { from, to } of action.files) {
          runtime.rename(normalize(value('root'), from), normalize(value('root'), to));
        }
        return;
      case 'compress_files': {
        const entries = (action.files as string[]).flatMap((file) => {
          const node = fs.find(normalize(value('root'), file));
          return node ? toArchiveEntries(normalize(file).slice(1), node) : [];
        });
        fs.write(at('name'), pack(action.format, entries));
        return;
      }
      case 'decompress_file':
        return runtime.extract(at('file'), value('root'));
      case 'update_startup_variable':
        server.variables[value('env_variable')] = value('value');
        return runtime.setPendingRestart();
      case 'update_startup_command':
        server.startup = value('command');
        return runtime.setPendingRestart();
      case 'update_startup_docker_image':
        server.image = value('image');
        return runtime.setPendingRestart();
      case 'http_request':
        // nothing leaves the dev server, every request succeeds
        output('output_status_into', '200');
        output('output_body_into', '{}');
        return;
      case 'patch_files':
        runtime.patch(value('root'), value('patch'), action.strip);
        return;
      case 'pull_file':
        runtime.writeFile(
          normalize(value('root'), action.file_name === null ? fileNameOf(value('url')) : value('file_name')),
          pulledContent(value('url')),
          null,
        );
        return;
      default:
        throw new Error(`unknown step ${action.type}`);
    }
  }
}

const contains = (line: string, search: string, caseInsensitive: boolean) =>
  caseInsensitive ? line.toLowerCase().includes(search.toLowerCase()) : line.includes(search);

/** Step values are either literal or reference a variable set by an earlier step. */
function resolve(value: string | Row, variables: Record<string, string>): string {
  if (typeof value === 'string') return value;
  const resolved = variables[value?.variable];
  if (resolved === undefined) throw new Error(`variable ${value?.variable} is not set`);
  return resolved;
}
