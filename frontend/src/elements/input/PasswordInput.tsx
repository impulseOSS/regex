import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { forwardRef, ReactNode, useRef } from 'react';
import { makeComponentHookable } from 'shared';
import { useMergedRef, useUncontrolled } from '@/lib/hooks.ts';
import type { PasswordGeneratorConstraints } from '@/lib/auth/passwordGenerator.ts';
import ActionIcon from '@/elements/buttons/ActionIcon.tsx';
import PasswordGeneratorPopover from '@/elements/input/PasswordGeneratorPopover.tsx';
import TextInput, { type TextInputProps } from '@/elements/input/TextInput.tsx';
import Group from '@/elements/layout/Group.tsx';
import { ignorePasswordManagerProps } from '@/lib/passwordManager.ts';
import { useTranslations } from '@/providers/TranslationProvider.tsx';

const VisibilityToggleIcon = ({ reveal }: { reveal: boolean }) =>
  reveal ? <FontAwesomeIcon icon={faEyeSlash} className='text-foreground' /> : <FontAwesomeIcon icon={faEye} className='text-foreground' />;

export interface PasswordInputProps extends Omit<TextInputProps, 'rightSection' | 'type'> {
  withGenerator?: boolean;
  generatorConstraints?: PasswordGeneratorConstraints;
  onGenerate?: (password: string) => void;
  actions?: ReactNode;
  visible?: boolean;
  defaultVisible?: boolean;
  onVisibilityChange?: (visible: boolean) => void;
  visibilityToggleIcon?: (props: { reveal: boolean }) => ReactNode;
  hideToggle?: boolean;
}

function setNativeInputValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  (
    {
      className,
      value,
      withGenerator,
      generatorConstraints,
      onGenerate,
      visible,
      defaultVisible,
      onVisibilityChange,
      actions,
      visibilityToggleIcon,
      hideToggle,
      ...rest
    },
    ref,
  ) => {
    const { t } = useTranslations();
    const inputRef = useRef<HTMLInputElement>(null);
    const mergedRef = useMergedRef(ref, inputRef);

    const [revealed, setRevealed] = useUncontrolled({
      value: visible,
      defaultValue: defaultVisible,
      finalValue: false,
      onChange: onVisibilityChange,
    });

    const generate = (password: string) => {
      if (inputRef.current) setNativeInputValue(inputRef.current, password);
      setRevealed(true);
      onGenerate?.(password);
    };

    const ToggleIcon = visibilityToggleIcon ?? VisibilityToggleIcon;
    const hasRightSection = Boolean(withGenerator || actions || !hideToggle);

    return (
      <TextInput
        ref={mergedRef}
        className={className}
        type={revealed ? 'text' : 'password'}
        value={value ?? undefined}
        placeholder={typeof rest.label === 'string' ? rest.label : undefined}
        {...(rest.autoComplete ? undefined : { ...ignorePasswordManagerProps, autoComplete: 'new-password' })}
        rightSection={
          hasRightSection ? (
            <Group gap={2} wrap='nowrap'>
              {actions}
              {withGenerator && (
                <PasswordGeneratorPopover
                  onGenerate={generate}
                  constraints={generatorConstraints}
                  disabled={rest.disabled || rest.readOnly}
                />
              )}
              {!hideToggle && (
                <ActionIcon
                  variant='subtle'
                  color='gray'
                  disabled={rest.disabled}
                  aria-label={t('common.elements.passwordInput.toggleVisibility', {})}
                  aria-pressed={revealed}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setRevealed(!revealed)}
                >
                  <ToggleIcon reveal={revealed ?? false} />
                </ActionIcon>
              )}
            </Group>
          ) : undefined
        }
        {...rest}
      />
    );
  },
);

export default makeComponentHookable(PasswordInput);
