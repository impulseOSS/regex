import { cn } from "@/lib/utils"

import { IconPlaceholder } from "@/components/ui/icon-placeholder"

function Spinner({ className, key: _key, ...props }: React.ComponentProps<"svg">) {
  void _key;
  return (
    <IconPlaceholder
      lucide="Loader2Icon"
      tabler="IconLoader"
      hugeicons="Loading03Icon"
      phosphor="SpinnerIcon"
      remixicon="RiLoaderLine"
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  )
}

export { Spinner }
