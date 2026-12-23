import { basename } from './vfs.ts';

export const fileNameOf = (url: string) => decodeURIComponent(basename(new URL(url).pathname)) || 'download';

/** The mock never reaches out to the network, pulled files say where they would have come from. */
export const pulledContent = (url: string) =>
  `This file stands in for ${url}, the mock backend does not download anything.\n`;
