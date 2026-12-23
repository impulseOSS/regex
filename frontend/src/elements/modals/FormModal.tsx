import type { ModalProps } from '@/elements/modals/Modal.tsx';
import { ReactNode, SubmitEventHandler } from 'react';
import { Modal } from './Modal.tsx';

type FormModalProps = Omit<ModalProps, 'children' | 'onSubmit'> & {
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  isDirty?: boolean;
  loading?: boolean;
  children: ReactNode;
};

export default function FormModal({ onSubmit, isDirty = false, loading = false, children, ...props }: FormModalProps) {
  return (
    <Modal {...props} closeOnEscape={!isDirty && !loading}>
      <form
        onSubmit={(e) => {
          e.stopPropagation();
          onSubmit(e);
        }}
      >
        {children}
      </form>
    </Modal>
  );
}
