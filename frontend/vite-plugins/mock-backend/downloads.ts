import { archiveExtension, pack } from './archive.ts';
import { type Context, HttpError, Reply, type Router, attachment } from './http.ts';
import { token } from './util.ts';

interface Download {
  name: string;
  content: () => Buffer;
}

const downloads = new Map<string, Download>();

/** Registers a file and returns the signed url it can be fetched from, like the node daemon hands out. */
export function offerDownload(ctx: Context, node: string, name: string, content: () => Buffer): { url: string } {
  const id = token();
  downloads.set(id, { name, content });
  if (downloads.size > 200) downloads.delete(downloads.keys().next().value!);
  return { url: `${ctx.origin}/wings-proxy/${node}/download/${id}` };
}

export const offerArchive = (
  ctx: Context,
  node: string,
  name: string,
  format: string,
  entries: () => Parameters<typeof pack>[1],
) => offerDownload(ctx, node, name + archiveExtension(format), () => pack(format, entries()));

export function downloadRoutes(router: Router) {
  router.get(
    '/wings-proxy/:node/download/:id',
    ({ params }) => {
      const download = downloads.get(params.id);
      if (!download) throw new HttpError(404, 'download not found or expired');
      return attachment(download.name, download.content());
    },
    { guest: true },
  );
  // what the setup checks to find out whether a browser can reach the node
  router.get('/wings-proxy/:node/api/system', () => ({ version: 'mock' }), { guest: true });
  router.add('OPTIONS', '/wings-proxy/:node/api/system', () => new Reply(null, {}, 204), { guest: true });
}
