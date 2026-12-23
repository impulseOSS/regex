import { ReactNode } from 'react';

export interface DownloadTriggerProps {
  data: string | Blob;
  fileName?: string;
  mimeType?: string;
  children: (props: { download: () => void }) => ReactNode;
}

/** Renders children with a `download` callback that saves `data` as a file. */
export default function DownloadTrigger({ data, fileName = 'download', mimeType, children }: DownloadTriggerProps) {
  const download = () => {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType ?? 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <>{children({ download })}</>;
}
