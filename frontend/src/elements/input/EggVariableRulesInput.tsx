import { ReactNode, useEffect, useId, useState } from 'react';
import { makeComponentHookable } from 'shared';
import Button from '@/elements/buttons/Button.tsx';
import Autocomplete from '@/elements/input/Autocomplete.tsx';
import Checkbox from '@/elements/input/Checkbox.tsx';
import MultiSelect from '@/elements/input/MultiSelect.tsx';
import NumberInput from '@/elements/input/NumberInput.tsx';
import Select from '@/elements/input/Select.tsx';
import TagsInput from '@/elements/input/TagsInput.tsx';
import TextArea from '@/elements/input/TextArea.tsx';
import TextInput from '@/elements/input/TextInput.tsx';
import Group from '@/elements/layout/Group.tsx';
import Stack from '@/elements/layout/Stack.tsx';
import { X } from 'lucide-react';
import UnstyledButton from '@/elements/buttons/UnstyledButton.tsx';
import Popover from '@/elements/overlays/Popover.tsx';
import Tooltip from '@/elements/overlays/Tooltip.tsx';
import Text from '@/elements/typography/Text.tsx';
import { cn } from '@/lib/utils.ts';
import { RuleDefinition, RuleValidator, useRuleValidator } from '@/lib/ruleValidator.ts';
import { useTranslations } from '@/providers/TranslationProvider.tsx';

type Mode = 'editor' | 'text';

interface Props {
  label?: ReactNode;
  description?: string;
  error?: ReactNode;
  value?: string[];
  onChange: (rules: string[]) => void;
  envVariables: string[];
}

interface Editor {
  definition: RuleDefinition;
  slots: string[];
  index: number | null;
  attempted: boolean;
}

interface Problem {
  message: string;
  color: 'red' | 'orange';
}

const VERSIONS = ['1', '2', '3', '4', '5', '6', '7', '8', 'max'];
const MONOSPACE = { input: { fontFamily: 'var(--font-mono)' } };
const NO_PORTAL = { withinPortal: false };

const parseRule = (rule: string): [string, string] => {
  const separator = rule.indexOf(':');

  return separator === -1 ? [rule, ''] : [rule.slice(0, separator), rule.slice(separator + 1)];
};

const findDefinition = (catalog: RuleDefinition[], name: string) =>
  catalog.find((definition) => definition.name === name || definition.aliases.includes(name));

// argument slots are joined with ',' to rebuild the rule
const toSlots = (definition: RuleDefinition, args: string): string[] => {
  switch (definition.arguments) {
    case 'none':
      return [];
    case 'numberRange':
      return args.split(',').slice(0, 2);
    case 'fieldValues': {
      const [field, ...values] = args.split(',');
      return [field, values.join(',')];
    }
    default:
      return [args];
  }
};

const composeRule = (definition: RuleDefinition, slots: string[]): string => {
  const args = slots.filter((slot) => slot !== '').join(',');

  return args ? `${definition.name}:${args}` : definition.name;
};

const referencedVariables = (definition: RuleDefinition, args: string): string[] => {
  switch (definition.arguments) {
    case 'field':
    case 'fieldValues':
      return args ? [args.split(',')[0]] : [];
    case 'fields':
      return args ? args.split(',') : [];
    default:
      return [];
  }
};

// Laravel-style `a|b` strings, gluing back regex rules whose pattern contains a `|`
const splitRules = (text: string, validator: RuleValidator): string[] => {
  const pieces = text
    .replace(/\r?\n/g, '|')
    .split('|')
    .map((piece) => piece.trim())
    .filter(Boolean);

  const rules: string[] = [];
  for (let index = 0; index < pieces.length; index++) {
    let rule = pieces[index];

    if ((rule.startsWith('regex:') || rule.startsWith('not_regex:')) && validator.checkRule(rule)) {
      for (let end = index + 1; end < pieces.length; end++) {
        const candidate = pieces.slice(index, end + 1).join('|');
        if (!validator.checkRule(candidate)) {
          rule = candidate;
          index = end;
          break;
        }
      }
    }

    rules.push(rule);
  }

  return rules;
};

function EggVariableRulesInput({ label, description, error, value = [], onChange, envVariables }: Props) {
  const { t } = useTranslations();
  const labelId = useId();
  const validator = useRuleValidator();

  const [mode, setMode] = useState<Mode>('editor');
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (search) setSelectedIndex(0);
  }, [search]);

  if (!validator) {
    return <TagsInput label={label} description={description} error={error} value={value} onChange={onChange} />;
  }

  const variableOptions = envVariables.filter(Boolean);

  const argumentHint = (definition: RuleDefinition): string | null => {
    switch (definition.arguments) {
      case 'none':
        return null;
      case 'flag':
        return t('common.elements.eggVariableRulesInput.flag', { flag: definition.flag ?? '' });
      case 'number':
        return t('common.elements.eggVariableRulesInput.value', {});
      case 'numberRange':
        return `${t('common.elements.eggVariableRulesInput.minimum', {})}, ${t('common.elements.eggVariableRulesInput.maximum', {})}`;
      case 'version':
        return t('common.elements.eggVariableRulesInput.version', {});
      case 'field':
        return t('common.elements.eggVariableRulesInput.variable', {});
      case 'fields':
        return t('common.elements.eggVariableRulesInput.variables', {});
      case 'fieldValues':
        return `${t('common.elements.eggVariableRulesInput.variable', {})}, ${t('common.elements.eggVariableRulesInput.values', {})}`;
      case 'values':
        return t('common.elements.eggVariableRulesInput.values', {});
      case 'formats':
        return t('common.elements.eggVariableRulesInput.formats', {});
      case 'pattern':
        return t('common.elements.eggVariableRulesInput.pattern', {});
    }
  };

  const ruleProblem = (rule: string): Problem | null => {
    const ruleError = validator.checkRule(rule);
    if (ruleError) return { message: ruleError, color: 'red' };

    const [ruleName, args] = parseRule(rule);
    const definition = findDefinition(validator.catalog, ruleName);
    const unknown = definition
      ? referencedVariables(definition, args).find((variable) => !variableOptions.includes(variable))
      : undefined;

    return unknown
      ? { message: t('common.elements.eggVariableRulesInput.unknownVariable', { variable: unknown }), color: 'orange' }
      : null;
  };

  const changeMode = (next: Mode) => {
    if (next === mode) return;

    if (next === 'text') {
      setDraft(value.join('|'));
      setEditor(null);
    }

    setMode(next);
  };

  const addRule = (rule: string) => {
    onChange([...value, rule]);
    setSearch('');
    setSearchError(null);
  };

  const submitOption = (option: string) => {
    const definition = option.includes(':') ? undefined : findDefinition(validator.catalog, option);

    if (definition && definition.arguments !== 'none') {
      setEditor({ definition, slots: [], index: null, attempted: false });
      setSearch('');
      setDropdownOpen(false);
      return;
    }

    const ruleError = validator.checkRule(option);
    if (ruleError) {
      setSearchError(ruleError);
      return;
    }

    addRule(option);
  };

  const openEditor = (index: number) => {
    const [ruleName, args] = parseRule(value[index]);
    const definition = findDefinition(validator.catalog, ruleName);
    if (!definition) return;

    setDropdownOpen(false);
    setEditor({ definition, slots: toSlots(definition, args), index, attempted: false });
  };

  const removeRule = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
    setEditor(null);
  };

  const commitEditor = () => {
    if (!editor) return;

    const rule = composeRule(editor.definition, editor.slots);
    if (validator.checkRule(rule)) {
      setEditor({ ...editor, attempted: true });
      return;
    }

    onChange(
      editor.index === null ? [...value, rule] : value.map((current, i) => (i === editor.index ? rule : current)),
    );
    setEditor(null);
  };

  const setSlot = (index: number, slot: string) =>
    setEditor((current) => {
      if (!current) return current;

      const slots = [...current.slots];
      slots[index] = slot;
      return { ...current, slots };
    });

  const searchName = parseRule(search.trim())[0];
  const matches = (definition: RuleDefinition, match: (name: string) => boolean) =>
    match(definition.name) || definition.aliases.some(match);
  const options = search.includes(':')
    ? []
    : searchName
      ? [
          ...validator.catalog.filter((definition) => matches(definition, (name) => name.startsWith(searchName))),
          ...validator.catalog.filter(
            (definition) =>
              !matches(definition, (name) => name.startsWith(searchName)) &&
              matches(definition, (name) => name.includes(searchName)),
          ),
        ]
      : validator.catalog;

  const renderArguments = (current: Editor) => {
    const { definition, slots } = current;

    const variableInput = (slot: number, inputLabel: string) => (
      <Autocomplete
        label={inputLabel}
        data={variableOptions}
        value={slots[slot] ?? ''}
        onChange={(next) => setSlot(slot, next)}
        comboboxProps={NO_PORTAL}
      />
    );
    const listInput = (slot: number, inputLabel: string, placeholder?: string) => (
      <TextInput
        label={inputLabel}
        description={t('common.elements.eggVariableRulesInput.commaSeparated', {})}
        placeholder={placeholder}
        value={slots[slot] ?? ''}
        onChange={(e) => setSlot(slot, e.target.value)}
      />
    );

    switch (definition.arguments) {
      case 'none':
        return null;
      case 'flag':
        return (
          <Checkbox
            label={t('common.elements.eggVariableRulesInput.flag', { flag: definition.flag ?? '' })}
            checked={slots[0] === definition.flag}
            onChange={(e) => setSlot(0, e.target.checked ? (definition.flag ?? '') : '')}
          />
        );
      case 'number':
        return (
          <NumberInput
            label={t('common.elements.eggVariableRulesInput.value', {})}
            value={slots[0] ?? ''}
            onChange={(next) => setSlot(0, String(next))}
            data-autofocus
          />
        );
      case 'numberRange':
        return (
          <Group grow>
            <NumberInput
              label={t('common.elements.eggVariableRulesInput.minimum', {})}
              value={slots[0] ?? ''}
              onChange={(next) => setSlot(0, String(next))}
              data-autofocus
            />
            <NumberInput
              label={t('common.elements.eggVariableRulesInput.maximum', {})}
              value={slots[1] ?? ''}
              onChange={(next) => setSlot(1, String(next))}
            />
          </Group>
        );
      case 'version':
        return (
          <Select
            label={t('common.elements.eggVariableRulesInput.version', {})}
            data={VERSIONS}
            value={slots[0] || null}
            onChange={(next) => setSlot(0, next ?? '')}
            allowDeselect
            comboboxProps={NO_PORTAL}
          />
        );
      case 'field':
        return variableInput(0, t('common.elements.eggVariableRulesInput.variable', {}));
      case 'fields':
        return (
          <MultiSelect
            label={t('common.elements.eggVariableRulesInput.variables', {})}
            data={variableOptions}
            value={slots[0] ? slots[0].split(',') : []}
            onChange={(next) => setSlot(0, next.join(','))}
            comboboxProps={NO_PORTAL}
          />
        );
      case 'fieldValues':
        return (
          <>
            {variableInput(0, t('common.elements.eggVariableRulesInput.variable', {}))}
            {listInput(1, t('common.elements.eggVariableRulesInput.values', {}))}
          </>
        );
      case 'values':
        return listInput(0, t('common.elements.eggVariableRulesInput.values', {}));
      case 'formats':
        return listInput(0, t('common.elements.eggVariableRulesInput.formats', {}), 'Y-m-d,H:i');
      case 'pattern':
        return (
          <TextInput
            label={t('common.elements.eggVariableRulesInput.pattern', {})}
            placeholder='/^[a-z0-9_]+$/i'
            value={slots[0] ?? ''}
            onChange={(e) => setSlot(0, e.target.value)}
            styles={MONOSPACE}
            data-autofocus
          />
        );
    }
  };

  const problems = value.flatMap((rule) => {
    const problem = ruleProblem(rule);
    return problem ? [{ rule, ...problem }] : [];
  });

  const editorRule = editor ? composeRule(editor.definition, editor.slots) : null;
  const editorError = editor && editorRule ? validator.checkRule(editorRule) : null;

  const modes: { value: Mode; label: string }[] = [
    { value: 'editor', label: t('common.elements.eggVariableRulesInput.editorMode', {}) },
    { value: 'text', label: t('common.elements.eggVariableRulesInput.textMode', {}) },
  ];

  const activeOptionValue = search.includes(':') ? search.trim() : (options[selectedIndex]?.name ?? null);

  return (
    <Stack gap={4}>
      <Group justify='space-between' align='center' gap='xs' wrap='nowrap'>
        {label ? (
          <span id={labelId} className='text-sm font-medium'>
            {label}
          </span>
        ) : (
          <span />
        )}
        <Group gap={6} wrap='nowrap' align='center'>
          {modes.map(({ value: modeValue, label: modeLabel }) => (
            <UnstyledButton key={modeValue} onClick={() => changeMode(modeValue)}>
              <Text
                size='xs'
                fw={mode === modeValue ? 700 : 400}
                c={mode === modeValue ? undefined : 'dimmed'}
                className={mode === modeValue ? 'text-primary' : undefined}
              >
                {modeLabel}
              </Text>
            </UnstyledButton>
          ))}
        </Group>
      </Group>
      {description && <p className='text-sm text-muted-foreground'>{description}</p>}

      {mode === 'text' ? (
        <TextArea
          aria-labelledby={label ? labelId : undefined}
          description={t('common.elements.eggVariableRulesInput.textDescription', {})}
          placeholder='required|string|max:20'
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            onChange(splitRules(e.target.value, validator));
          }}
          autosize
          minRows={2}
          spellCheck={false}
          styles={MONOSPACE}
        />
      ) : (
        <Popover
          opened={editor !== null}
          onChange={(next) => {
            if (!next) setEditor(null);
          }}
          position='bottom-start'
        >
          <Popover.Target>
            <div className='relative'>
              <div
                className={cn(
                  'flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5',
                  (error || problems.some((problem) => problem.color === 'red')) && 'border-destructive',
                )}
                onClick={() => setDropdownOpen(true)}
              >
                {value.map((rule, index) => {
                  const problem = ruleProblem(rule);
                  const pill = (
                    <span
                      key={`${index}-${rule}`}
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1 rounded-full bg-secondary py-0.5 pr-1.5 pl-2.5 font-mono text-xs text-secondary-foreground',
                        problem?.color === 'red' && 'bg-red-500/15 text-red-600 dark:text-red-400',
                        problem?.color === 'orange' && 'bg-orange-500/15 text-orange-600 dark:text-orange-400',
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditor(index);
                      }}
                    >
                      {rule}
                      <button
                        type='button'
                        aria-label={t('common.button.remove', {})}
                        className='cursor-pointer rounded-full p-0.5 opacity-60 transition-opacity hover:opacity-100'
                        onClick={(e) => {
                          e.stopPropagation();
                          removeRule(index);
                        }}
                      >
                        <X className='size-3' />
                      </button>
                    </span>
                  );

                  return problem ? (
                    <Tooltip key={`${index}-${rule}`} label={problem.message}>
                      {pill}
                    </Tooltip>
                  ) : (
                    pill
                  );
                })}
                <input
                  aria-labelledby={label ? labelId : undefined}
                  className='min-w-24 flex-1 bg-transparent font-mono text-sm outline-none placeholder:text-muted-foreground'
                  value={search}
                  placeholder={value.length === 0 ? t('common.elements.eggVariableRulesInput.addRule', {}) : undefined}
                  onFocus={() => setDropdownOpen(true)}
                  onBlur={() => window.setTimeout(() => setDropdownOpen(false), 120)}
                  onChange={(e) => {
                    setSearch(e.currentTarget.value);
                    setSearchError(null);
                    setDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    // the field lives inside the egg variable form, Enter must never submit it
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (dropdownOpen && activeOptionValue) submitOption(activeOptionValue);
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setDropdownOpen(true);
                      setSelectedIndex((current) => (options.length > 0 ? (current + 1) % options.length : 0));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setDropdownOpen(true);
                      setSelectedIndex((current) =>
                        options.length > 0 ? (current - 1 + options.length) % options.length : 0,
                      );
                    } else if (e.key === 'Escape') {
                      setDropdownOpen(false);
                    } else if (e.key === 'Backspace' && search === '' && value.length > 0) {
                      e.preventDefault();
                      removeRule(value.length - 1);
                    }
                  }}
                />
              </div>

              {dropdownOpen && editor === null && (
                <div className='absolute inset-x-0 top-full z-50 mt-1 max-h-65 overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md'>
                  {search.includes(':') ? (
                    <button
                      type='button'
                      className='block w-full cursor-pointer rounded-sm bg-accent px-2 py-1.5 text-left text-sm'
                      onMouseDown={(e) => {
                        e.preventDefault();
                        submitOption(search.trim());
                      }}
                    >
                      <Text size='sm' ff='monospace'>
                        {t('common.button.add', {})} {search.trim()}
                      </Text>
                    </button>
                  ) : options.length === 0 ? (
                    <div className='px-2 py-1.5 text-center text-sm text-muted-foreground'>
                      {t('elements.selectInput.noResults', {})}
                    </div>
                  ) : (
                    options.map((definition, index) => (
                      <button
                        key={definition.name}
                        type='button'
                        className={cn(
                          'block w-full cursor-pointer rounded-sm px-2 py-1.5 text-left',
                          index === selectedIndex && 'bg-accent text-accent-foreground',
                        )}
                        onMouseEnter={() => setSelectedIndex(index)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          submitOption(definition.name);
                        }}
                      >
                        <Group justify='space-between' wrap='nowrap' gap='xs'>
                          <Text size='sm' ff='monospace'>
                            {definition.name}
                          </Text>
                          {argumentHint(definition) && (
                            <Text size='xs' c='dimmed' truncate>
                              {argumentHint(definition)}
                            </Text>
                          )}
                        </Group>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </Popover.Target>

          <Popover.Dropdown className='w-md max-w-[90vw]'>
            {editor && (
              <Stack gap='xs'>
                <Text size='sm' fw={600} ff='monospace'>
                  {editor.definition.name}
                </Text>
                {renderArguments(editor)}
                <Text size='xs' ff='monospace' c={editor.attempted && editorError ? 'red' : 'dimmed'}>
                  {editor.attempted && editorError ? editorError : editorRule}
                </Text>
                <Group gap='xs' justify='flex-end'>
                  {editor.index !== null && (
                    <Button size='xs' variant='subtle' color='red' onClick={() => removeRule(editor.index!)}>
                      {t('common.button.remove', {})}
                    </Button>
                  )}
                  <Button size='xs' variant='default' onClick={() => setEditor(null)}>
                    {t('common.button.cancel', {})}
                  </Button>
                  <Button size='xs' onClick={commitEditor}>
                    {editor.index === null ? t('common.button.add', {}) : t('common.button.update', {})}
                  </Button>
                </Group>
              </Stack>
            )}
          </Popover.Dropdown>
        </Popover>
      )}

      {searchError && (
        <p role='alert' className='text-sm text-destructive'>
          {searchError}
        </p>
      )}
      {problems.map((problem, index) => (
        <Text key={`${index}-${problem.rule}`} size='xs' c={problem.color}>
          <Text span ff='monospace' size='xs'>
            {problem.rule}
          </Text>
          : {problem.message}
        </Text>
      ))}
      {error && (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      )}
    </Stack>
  );
}

export default makeComponentHookable(EggVariableRulesInput);
