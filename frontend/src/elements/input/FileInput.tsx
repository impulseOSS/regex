import { FileUp, X } from 'lucide-react';
import { forwardRef, useRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { radiusCss } from '@/lib/styleProps.ts';
import { CommonInputProps, InputWrapper, inputSizeClass, useGeneratedId } from './InputWrapper.tsx';

export interface FileInputProps extends CommonInputProps, Omit<React.ComponentPropsWithoutRef<'input'>, keyof CommonInputProps | 'type' | 'value' | 'defaultValue' | 'onChange' | 'size' | 'color' | 'multiple'> {
  value?: File | File[] | null;
  defaultValue?: File | File[] | null;
  onChange?(files: File | File[] | null): void;
  multiple?: boolean;
  accept?: string;
  placeholder?: string;
  clearable?: boolean;
  leftSection?: React.ReactNode;
  rightSection?: React.ReactNode;
  variant?: string;
}

const FileInput = forwardRef<HTMLInputElement, FileInputProps>(
  ({ className, value, defaultValue, onChange, multiple, accept, placeholder, clearable, label, description, error, leftSection, rightSection, classNames, styles, size, radius, id, disabled, readOnly, ...rest }, ref) => {
    const inputId = useGeneratedId(id);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap: _gap, rowGap: _rowGap, columnGap: _columnGap, withAsterisk, required, wrapperProps, labelProps, descriptionProps, errorProps, maw, miw, w, size: _domSize, value: _domValue, defaultValue: _domDefaultValue, onChange: _domOnChange, h: _h, mih: _mih, mah: _mah, ...domProps } = rest as FileInputProps;
    void _domOnChange; void _domSize; void _domValue; void _domDefaultValue;
    void defaultValue;

    const files = value == null ? [] : Array.isArray(value) ? value : [value];
    const displayText = files.length ? files.map((f) => f.name).join(', ') : '';

    const pick = (nextFiles: FileList | null) => {
      if (!nextFiles) return;
      const picked = Array.from(nextFiles);
      if (multiple) onChange?.(picked);
      else onChange?.(picked[0] ?? null);
    };

    return (
      <InputWrapper
        label={label}
        description={description}
        error={error}
        withAsterisk={withAsterisk}
        required={required}
        wrapperProps={wrapperProps}
        labelProps={labelProps}
        descriptionProps={descriptionProps}
        errorProps={errorProps}
        classNames={classNames}
        styles={styles}
        inputId={inputId}
        className={className}
        maw={maw}
        miw={miw}
        w={w}
        m={m} mx={mx} my={my} mt={mt} mr={mr} mb={mb} ml={ml}
        p={p} px={px} py={py} pt={pt} pr={pr} pb={pb} pl={pl}
      >
        <div className='relative'>
          <button
            type='button'
            disabled={disabled}
            aria-disabled={disabled || readOnly}
            className={cn(
              'flex h-9 w-full cursor-pointer items-center gap-2 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs transition-colors outline-none hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50',
              inputSizeClass(size),
              leftSection ? 'pl-9' : '',
              classNames?.input,
            )}
            style={{ borderRadius: radiusCss(radius), ...styles?.input }}
            onClick={() => !disabled && !readOnly && fileInputRef.current?.click()}
          >
            {leftSection ?? <FileUp className='size-4 shrink-0 text-muted-foreground' aria-hidden />}
            <span className={cn('min-w-0 flex-1 truncate text-left', !displayText && 'text-muted-foreground')}>{displayText || placeholder || (typeof label === 'string' ? label : '')}</span>
            {rightSection}
          </button>
          {clearable && files.length > 0 && !disabled && (
            <button
              type='button'
              aria-label='Clear files'
              className='absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-sm text-muted-foreground hover:text-foreground'
              onClick={(event) => {
                event.stopPropagation();
                onChange?.(multiple ? [] : null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            >
              <X className='size-4' />
            </button>
          )}
          <input
            ref={(node) => {
              fileInputRef.current = node;
              if (typeof ref === 'function') ref(node);
              else if (ref && typeof ref === 'object') (ref as React.MutableRefObject<HTMLInputElement | null>).current = node;
            }}
            id={inputId}
            type='file'
            multiple={multiple}
            accept={accept}
            disabled={disabled}
            readOnly={readOnly}
            className='sr-only'
            {...domProps}
            onChange={(event) => pick(event.currentTarget.files)}
          />
        </div>
      </InputWrapper>
    );
  },
);

export default makeComponentHookable(FileInput);
