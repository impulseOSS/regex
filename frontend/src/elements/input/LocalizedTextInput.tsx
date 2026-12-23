import Select from '@/elements/input/Select.tsx';
import TextInput, { type TextInputProps } from '@/elements/input/TextInput.tsx';
import { useCallback, useMemo, useState } from 'react';
import { makeComponentHookable } from 'shared';
import { getTranslations, useTranslations } from '@/providers/TranslationProvider.tsx';

interface LocalizedTextInputProps extends Omit<TextInputProps, 'value' | 'onChange'> {
  languages: string[];
  value: string | null;
  setValue: (value: string | null) => void;
  valueTranslations: Record<string, string>;
  setValueTranslations: (translations: Record<string, string>) => void;
  languageLabels?: Record<string, string>;
  placeholders?: Record<string, string>;
}

const EN = 'en';

const getLanguageName = (code: string, overrides?: Record<string, string>): string => {
  if (overrides?.[code]) return overrides[code];
  try {
    const name = new Intl.DisplayNames([getTranslations().language], { type: 'language' }).of(code);
    return name ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
};

function LocalizedTextInput({
  languages,
  value,
  setValue,
  valueTranslations,
  setValueTranslations,
  languageLabels,
  placeholders,
  label,
  disabled,
  required,
  withAsterisk,
  ...inputProps
}: LocalizedTextInputProps) {
  const { t } = useTranslations();
  const isRequired = typeof withAsterisk === 'boolean' ? withAsterisk : required;
  const allLanguages = useMemo(() => {
    const codes = [EN, ...languages.filter((c) => c !== EN)];
    return [...new Set(codes)];
  }, [languages]);

  const [selectedLang, setSelectedLang] = useState<string>(EN);

  const selectData = useMemo(
    () =>
      allLanguages.map((code) => ({
        value: code,
        label: getLanguageName(code, languageLabels),
      })),
    [allLanguages, languageLabels],
  );

  const isEnglish = selectedLang === EN;
  const currentValue = isEnglish ? (value ?? '') : (valueTranslations[selectedLang] ?? '');

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.currentTarget.value;

      if (isEnglish) {
        setValue(v === '' ? null : v);
      } else {
        const next = { ...valueTranslations };
        if (v === '') {
          delete next[selectedLang];
        } else {
          next[selectedLang] = v;
        }
        setValueTranslations(next);
      }
    },
    [isEnglish, selectedLang, setValue, valueTranslations, setValueTranslations],
  );

  return (
    <TextInput
      {...inputProps}
      label={
        <div className='flex w-full items-center justify-between gap-2'>
          <span className='flex min-w-0 flex-1 items-center'>
            {label}
            {isRequired && (
              <span aria-hidden className='text-destructive'>
                &nbsp;*
              </span>
            )}
          </span>
          <Select
            data={selectData}
            value={selectedLang}
            onChange={(v) => setSelectedLang(v ?? EN)}
            allowDeselect={false}
            size='xs'
            w={130}
            comboboxProps={{ withinPortal: true }}
            disabled={disabled}
            aria-label={t('common.form.language', {})}
            styles={{
              input: {
                fontWeight: 500,
                fontSize: 'var(--mantine-font-size-xs)',
              },
            }}
          />
        </div>
      }
      value={currentValue}
      placeholder={placeholders?.[selectedLang] ?? (typeof label === 'string' ? label : undefined)}
      onChange={handleChange}
      disabled={disabled}
    />
  );
}

export default makeComponentHookable(LocalizedTextInput);
