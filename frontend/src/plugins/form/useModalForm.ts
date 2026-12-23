import { useEffect } from 'react';
import { UseAsyncFormOptions, useAsyncForm } from '@/plugins/form/useAsyncForm.ts';

type UseModalFormOptions<T extends Record<string, any>> = Omit<UseAsyncFormOptions<T>, 'onSuccess'> & {
  onClose: () => void;
  opened?: boolean;
  hydrate?: () => T | undefined;
  closeOnSuccess?: boolean;
};

export function useModalForm<T extends Record<string, any>>({
  onClose,
  opened,
  hydrate,
  closeOnSuccess = true,
  ...options
}: UseModalFormOptions<T>) {
  const close = () => {
    form.reset();
    onClose();
  };

  const { form, handleSubmit, loading, isDirty } = useAsyncForm<T>({
    ...options,
    onSuccess: closeOnSuccess ? close : undefined,
  });

  useEffect(() => {
    if (!opened) return;

    const hydrated = hydrate?.();
    if (hydrated) {
      form.setValues(hydrated);
      form.resetDirty(hydrated);
    } else {
      form.reset();
    }
  }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = () => {
    if (loading) return;
    close();
  };

  return { form, handleClose, handleSubmit, loading, isDirty };
}
