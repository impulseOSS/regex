import { faGlobe } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { m } from 'motion/react';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ContainerRegistry, makeComponentHookable } from 'shared';
import AppIcon from '@/elements/AppIcon.tsx';
import ContentContainer from '@/elements/containers/ContentContainer.tsx';
import Copyright from '@/elements/Copyright.tsx';
import ExtensionSlot from '@/elements/ExtensionSlot.tsx';
import Select from '@/elements/input/Select.tsx';
import { stepEase, StepMotionProvider } from '@/elements/motion/StepMotion.tsx';
import { useContainerAutoHeight } from '@/plugins/viewport/useContainerAutoHeight.ts';
import { useCurrentWindow } from '@/providers/CurrentWindowProvider.tsx';
import { useTranslations } from '@/providers/TranslationProvider.tsx';
import { useGlobalStore } from '@/stores/global.ts';
import { useRouteDirection } from './AuthMotion.tsx';

let introPlayed = false;

export interface Props {
  title?: string;
  registry?: ContainerRegistry<Props>;
  children: ReactNode;
}

/* Apple sign-in experience: a calm, centered sheet on the system
 * background, large-title typography and the app icon presented like
 * an app on the Home Screen (HIG: onboarding, typography, layout). */
function AuthWrapper(props: Props) {
  const modifiedProps = useMemo(() => {
    let currentProps = props;

    if (props.registry) {
      for (const interceptor of props.registry.propsInterceptors) {
        currentProps = interceptor(currentProps);
      }
    }

    return currentProps;
  }, [props]);

  const { title, registry, children } = modifiedProps;

  const { t, language, setLanguage } = useTranslations();
  const settings = useGlobalStore((state) => state.settings);
  const languages = useGlobalStore((state) => state.languages);
  const authRegistry = window.extensionContext.extensionRegistry.pages.auth;
  const containerRef = useRef<HTMLDivElement>(null);
  const { getParent } = useCurrentWindow();
  const [playIntro] = useState(() => !introPlayed);
  const routeDirection = useRouteDirection();

  useEffect(() => {
    introPlayed = true;
  }, []);

  useContainerAutoHeight({
    containerRef,
    loading: false,
    getParent,
    layout: () => undefined,
    cssVariable: '--auth-page-height',
    useVisualViewportInset: true,
    deps: [getParent],
  });

  return (
    <ContentContainer title={settings.app.name}>
      <StepMotionProvider>
        <div ref={containerRef} className='flex flex-col overflow-auto h-(--auth-page-height) relative'>
          {/* soft ambient backdrop, like an Apple ID sign-in screen */}
          <div
            aria-hidden
            className='pointer-events-none absolute inset-x-0 top-0 h-[42vh]'
            style={{
              background:
                'radial-gradient(80% 100% at 50% 0%, color-mix(in srgb, var(--apple-accent) 9%, transparent), transparent 70%)',
            }}
          />

          <div className='m-auto flex flex-col items-center px-4 md:px-0 max-w-100 w-full relative py-8'>
            <ExtensionSlot components={authRegistry.prependedComponents} name='auth-prepended' />
            <ExtensionSlot components={registry?.prependedComponents ?? []} name='prepended' props={modifiedProps} />

            <m.div
              className='mb-7 w-full sm:w-fit flex justify-center'
              initial={playIntro ? { opacity: 0, scale: 0.85, y: 8 } : false}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.5, ease: stepEase }}
            >
              <AppIcon className='w-full sm:w-fit' />
            </m.div>

            <m.div
              className='flex flex-col items-center w-full'
              initial={playIntro || routeDirection === 0 ? { opacity: 0, y: 14 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: playIntro ? 0.12 : 0, ease: stepEase }}
            >
              {title && (
                <h1 className='text-[1.75rem] leading-tight font-bold tracking-[-0.022em] mb-5 text-center'>{title}</h1>
              )}

              <ExtensionSlot
                components={registry?.prependedContentComponents ?? []}
                name='prepended-content'
                props={modifiedProps}
              />

              {children}

              <ExtensionSlot
                components={registry?.appendedContentComponents ?? []}
                name='appended-content'
                props={modifiedProps}
              />

              {settings.user.allowChangingLanguage && languages.length > 1 && (
                <Select
                  className='mt-6'
                  size='xs'
                  aria-label={t('common.form.language', {})}
                  leftSection={<FontAwesomeIcon icon={faGlobe} size='sm' />}
                  data={languages.map((language) => ({
                    label: new Intl.DisplayNames([language], { type: 'language' }).of(language) ?? language,
                    value: language,
                  }))}
                  value={language}
                  onChange={(value) => value && setLanguage(value)}
                />
              )}

              <Copyright className='mt-6 text-sm items-center!' />
            </m.div>

            <ExtensionSlot components={authRegistry.appendedComponents} name='auth-appended' />
          </div>
        </div>
      </StepMotionProvider>
    </ContentContainer>
  );
}

export default makeComponentHookable(AuthWrapper);
