import { AnimatePresence, LazyMotion, m } from 'motion/react';
import { createPortal } from 'react-dom';
import { makeComponentHookable } from 'shared';
import Card from '@/elements/data-display/Card.tsx';

const loadMotionFeatures = () => import('@/lib/motionFeatures.ts').then((module) => module.default);

/* Floating glass capsule toolbar (HIG: toolbars, materials) — springs
 * up from the bottom edge above content. */
function ActionBar({ opened = false, children }: { opened?: boolean; children: React.ReactNode }) {
  return createPortal(
    <LazyMotion features={loadMotionFeatures}>
      <AnimatePresence>
        {opened && (
          <m.div
            className='pointer-events-none fixed inset-x-0 bottom-0 mb-4 flex justify-center z-90'
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
          >
            <Card
              p='sm'
              radius='xl'
              className='apple-glass flex! flex-row! flex-wrap! justify-center md:w-fit gap-2 pointer-events-auto mx-4 rounded-full! px-3!'
            >
              {children}
            </Card>
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>,
    document.body,
  );
}

export default makeComponentHookable(ActionBar);
