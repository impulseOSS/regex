import { HttpError } from './http.ts';

interface Change {
  /** Null for a created file. */
  from: string | null;
  /** Null for a deleted file. */
  to: string | null;
  content: string;
}

const stripPath = (header: string, strip: number): string | null => {
  const path = header.split('\t')[0].trim();
  return path === '/dev/null' ? null : path.split('/').slice(strip).join('/');
};

/** Applies a unified diff. Hunks may have moved, but their context has to match exactly. */
export function applyPatch(patch: string, strip: number, read: (path: string) => string | null): Change[] {
  const lines = patch.replaceAll('\r\n', '\n').split('\n');
  const changes: Change[] = [];

  for (let index = 0; index < lines.length; index++) {
    if (!lines[index].startsWith('--- ') || !lines[index + 1]?.startsWith('+++ ')) continue;
    const from = stripPath(lines[index].slice(4), strip);
    const to = stripPath(lines[index + 1].slice(4), strip);
    const original = from === null ? '' : read(from);
    if (original === null) throw new HttpError(417, `file ${from} not found`);

    const content = original === '' ? [] : original.split('\n');
    let offset = 0;
    index += 2;

    while (lines[index]?.startsWith('@@')) {
      const header = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(lines[index]);
      if (!header) throw new HttpError(417, 'invalid patch');
      let remainingOld = Number(header[2] ?? 1);
      let remainingNew = Number(header[3] ?? 1);
      const before: string[] = [];
      const after: string[] = [];
      for (index++; (remainingOld > 0 || remainingNew > 0) && index < lines.length; index++) {
        const [marker, text] = [lines[index][0] ?? ' ', lines[index].slice(1)];
        if (marker === '\\') continue;
        if (marker !== '+') {
          before.push(text);
          remainingOld--;
        }
        if (marker !== '-') {
          after.push(text);
          remainingNew--;
        }
      }
      while (lines[index]?.startsWith('\\')) index++;

      const expected = Math.max(0, Number(header[1]) - 1 + offset);
      const fits = (at: number) => at >= 0 && before.every((line, i) => content[at + i] === line);
      const candidates = content.map((_, at) => at).sort((a, b) => Math.abs(a - expected) - Math.abs(b - expected));
      const position = before.length === 0 ? Number(header[1]) + offset : candidates.find(fits);
      if (position === undefined) throw new HttpError(417, `patch does not apply to ${from ?? to}`);
      content.splice(position, before.length, ...after);
      offset += after.length - before.length + (position - expected) * Number(before.length > 0);
    }

    index--;
    const text = content.join('\n');
    // a created file has no trailing newline to inherit from the original
    changes.push({ from, to, content: from === null && text !== '' ? `${text}\n` : text });
  }

  if (changes.length === 0) throw new HttpError(417, 'patch contains no changes');
  return changes;
}
