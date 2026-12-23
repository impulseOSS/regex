import { Pipette } from 'lucide-react';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { radiusCss } from '@/lib/styleProps.ts';
import TextInput, { type TextInputProps } from '@/elements/input/TextInput.tsx';
import { useTranslations } from '@/providers/TranslationProvider.tsx';

export interface ColorInputProps extends Omit<TextInputProps, 'leftSection' | 'rightSection' | 'type'> {
  eyeDropperButtonProps?: Record<string, unknown>;
  swatches?: string[];
  withEyeDropper?: boolean;
  format?: 'hex' | 'hexa' | 'rgb' | 'rgba' | 'hsl' | 'hsla';
}

const ColorInput = forwardRef<HTMLInputElement, ColorInputProps>(
  ({ className, value, defaultValue, eyeDropperButtonProps, swatches, withEyeDropper = true, format, onChange, disabled, ...rest }, ref) => {
    const { t } = useTranslations();
    const [uncontrolled, setUncontrolled] = useState<string>(defaultValue !== undefined && defaultValue !== null ? String(defaultValue) : '');
    const current = value !== undefined && value !== null ? String(value) : uncontrolled;
    const [draft, setDraft] = useState(current);
    const colorInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
      setDraft(value !== undefined && value !== null ? String(value) : uncontrolled);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value]);

    const emit = (next: string) => {
      if (value === undefined) setUncontrolled(next);
      setDraft(next);
      onChange?.({ currentTarget: { value: next }, target: { value: next } } as React.ChangeEvent<HTMLInputElement>);
    };

    const swatch = (
      <button
        type='button'
        aria-label='Pick a color'
        disabled={disabled}
        className='relative h-6 w-8 shrink-0 cursor-pointer overflow-hidden rounded border border-input'
        style={{ borderRadius: radiusCss(rest.radius) }}
        onClick={() => colorInputRef.current?.click()}
      >
        <span className='absolute inset-0' style={{ backgroundColor: current || 'transparent' }} />
        <input
          ref={colorInputRef}
          type='color'
          tabIndex={-1}
          className='absolute inset-0 cursor-pointer opacity-0'
          value={/^#[0-9a-f]{6}$/i.test(current) ? current : '#000000'}
          onChange={(event) => emit(event.currentTarget.value)}
        />
      </button>
    );

    const eyeDropper = withEyeDropper && typeof window !== 'undefined' && 'EyeDropper' in window ? (
      <button
        type='button'
        className='cursor-pointer rounded-sm p-1 text-muted-foreground hover:text-foreground'
        aria-label={t('common.elements.colorInput.eyeDropper', {})}
        {...(eyeDropperButtonProps as object)}
        onClick={async () => {
          try {
            const dropper = new (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper();
            const result = await dropper.open();
            emit(result.sRGBHex);
          } catch {
            // user cancelled
          }
        }}
      >
        <Pipette className='size-4' />
      </button>
    ) : undefined;

    void swatches; void format;

    return (
      <TextInput
        ref={ref}
        className={cn(className)}
        value={draft}
        defaultValue={undefined}
        placeholder={typeof rest.label === 'string' ? rest.label : undefined}
        leftSection={swatch}
        rightSection={eyeDropper}
        rightSectionPointerEvents='all'
        onChange={(event) => {
          setDraft(event.currentTarget.value);
          if (value === undefined) setUncontrolled(event.currentTarget.value);
          onChange?.(event);
        }}
        disabled={disabled}
        {...rest}
      />
    );
  },
);

export default makeComponentHookable(ColorInput);
