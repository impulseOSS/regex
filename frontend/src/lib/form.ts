/**
 * A small Mantine-form-compatible form state hook (values/errors/validation
 * with zod schemas, list helpers, debounced live validation). Pages and the
 * form engine use the `@mantine/form` API shape; this replaces the library.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import deepEqual from 'fast-deep-equal';
import type { ZodType } from 'zod';

export type FormErrors = Record<string, any>;

export type FormValidateFn<T> = (values: T) => FormErrors;

export interface UseFormInput<T extends Record<string, any> = Record<string, any>, P = T> {
  initialValues?: T | (() => T);
  initialErrors?: FormErrors;
  validate?: FormValidateFn<T> | Record<string, (value: any, values: T) => string | boolean | null | undefined> | ((values: T) => FormErrors);
  validateInputOnChange?: boolean | string[];
  validateInputOnBlur?: boolean | string[];
  validateDebounce?: number;
  transformValues?: (values: T) => P;
  clearInputErrorOnChange?: boolean;
  clearInputErrorOnBlur?: boolean;
  onValuesChange?: (values: T, previousValues: T) => void;
  mode?: 'controlled' | 'uncontrolled';
  enhanceGetInputProps?: (payload: { form: unknown; field: string; action: { name: string; options?: { type?: string } }; props: Record<string, unknown> }) => Record<string, unknown>;
  validateRules?: Record<string, unknown>;
}

export interface GetInputPropsOptions {
  type?: 'checkbox' | 'radio';
  value?: unknown;
  withError?: boolean;
}

export interface FormInputProps {
  value: any;
  defaultValue?: any;
  checked?: any;
  error: any;
  onChange: (eventOrValue: any) => void;
  [key: string]: any;
}

export interface FormWatchPayload<V = any> {
  value: V;
  previousValue: V;
  field: string;
  touched: boolean;
}

export interface UseFormReturnType<T extends Record<string, any> = Record<string, any>, _P = any> {
  values: T & Record<string, any>;
  errors: FormErrors;
  setFieldValue: (path: string, value: any | ((previous: any) => any), options?: boolean | { forceUpdate?: boolean; touched?: boolean }) => void;
  getInputProps: (path: string, options?: GetInputPropsOptions) => FormInputProps;
  getValues: () => T;
  getTransformedValues: () => any;
  setValues: (values: any, validate?: boolean) => void;
  setFieldError: (path: string, error: string | boolean) => void;
  watch: (path: string, callback: (payload: FormWatchPayload) => void) => () => void;
  setErrors: (errors: FormErrors) => void;
  clearErrors: (...paths: string[]) => void;
  clearFieldError: (path: string) => void;
  reset: (values?: any) => void;
  resetDirty: (values?: any) => void;
  resetField: (path: string) => void;
  setInitialValues: (values: any) => void;
  initialize: (values: any) => void;
  insertListItem: (path: string, item: unknown, index?: number) => void;
  removeListItem: (path: string, index: number) => void;
  reorderListItem: (path: string, from: number, to: number) => void;
  validate: () => { hasErrors: boolean; errors: FormErrors };
  validateFieldValue: (path: string) => { hasError: boolean; error: unknown };
  isDirty: (path?: string) => boolean;
  isValid: (path?: string) => boolean;
  isTouched: (path?: string) => boolean;
  key: (path: string) => string;
  getInitialValues: () => T;
  onSubmit: (
    handler: (values: any, event?: React.FormEvent) => void,
    validationFailure?: (errors: FormErrors, values: any) => void,
  ) => (event?: React.FormEvent) => void;
  touched: Record<string, boolean>;
}

/* ---------------- path helpers ---------------- */

export function getByPath(obj: unknown, path: string): unknown {
  if (!path) return obj;
  let current: unknown = obj;
  for (const segment of path.split('.')) {
    if (current === null || current === undefined) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

function setByPathImmutable<T>(obj: T, path: string, value: unknown): T {
  const segments = path.split('.');
  const root: Record<string, unknown> = Array.isArray(obj) ? [...(obj as unknown[])] as unknown as Record<string, unknown> : { ...(obj as Record<string, unknown>) };
  let current: Record<string, unknown> = root;
  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i];
    const next = current[segment];
    const copy: Record<string, unknown> = Array.isArray(next) ? [...(next as unknown[])] as unknown as Record<string, unknown> : { ...(next as Record<string, unknown>) };
    current[segment] = copy;
    current = copy;
  }
  current[segments[segments.length - 1]] = value;
  return root as T;
}

function deleteByPathImmutable<T>(obj: T, path: string): T {
  const segments = path.split('.');
  const clone = structuredCloneLoose(obj);
  let current: Record<string, unknown> = clone as Record<string, unknown>;
  for (let i = 0; i < segments.length - 1; i++) {
    const next = current?.[segments[i]];
    if (!next || typeof next !== 'object') return obj;
    current = next as Record<string, unknown>;
  }
  if (current) delete current[segments[segments.length - 1]];
  return clone;
}

function structuredCloneLoose<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => structuredCloneLoose(item)) as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = structuredCloneLoose(v);
  return out as T;
}

function hasErrorsDeep(errors: Record<string, unknown>): boolean {
  for (const value of Object.values(errors)) {
    if (typeof value === 'string' && value.length > 0) return true;
    if (value === true) return true;
    if (value && typeof value === 'object' && hasErrorsDeep(value as Record<string, unknown>)) return true;
    if (Array.isArray(value) && value.some((v) => typeof v === 'string' && v)) return true;
  }
  return false;
}

/** Zod schema -> Mantine-style nested errors object. */
export function zodResolver(schema: ZodType): FormValidateFn<Record<string, unknown>> {
  return (values) => {
    const result = schema.safeParse(values);
    if (result.success) return {};
    const errors: Record<string, unknown> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.map(String).join('.');
      if (!path) continue;
      // only keep the first issue per leaf path
      if (getByPath(errors, path) !== undefined) continue;
      const segments = path.split('.');
      let current: Record<string, unknown> = errors;
      for (let i = 0; i < segments.length - 1; i++) {
        const segment = segments[i];
        const isIndex = /^\d+$/.test(segments[i + 1]);
        if (typeof current[segment] !== 'object' || current[segment] === null) {
          current[segment] = isIndex ? [] : {};
        }
        current = current[segment] as Record<string, unknown>;
      }
      current[segments[segments.length - 1]] = issue.message;
    }
    return errors;
  };
}

export function useForm<T extends Record<string, any> = Record<string, any>, P = T>(input: UseFormInput<T, P> = {}): UseFormReturnType<T, P> {
  const inputRef = useRef(input);
  inputRef.current = input;

  const initialRef = useRef<T>((typeof input.initialValues === 'function' ? (input.initialValues as () => T)() : input.initialValues ?? {}) as T);
  const [values, setValuesState] = useState<T>(() => initialRef.current);
  const [errors, setErrorsState] = useState<FormErrors>(input.initialErrors ?? {});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const debounceRef = useRef<number | undefined>(undefined);
  const keyCounters = useRef<Map<string, number>>(new Map());
  const watchersRef = useRef<Map<string, Set<(payload: FormWatchPayload) => void>>>(new Map());
  const prevValuesRef = useRef<T | null>(null);

  const runValidation = useCallback(
    (currentValues: T): FormErrors => {
      const validateOption = inputRef.current.validate;
      if (!validateOption) return {};
      let result: FormErrors;
      if (typeof validateOption === 'function') {
        result = validateOption(structuredCloneLoose(currentValues));
      } else {
        result = {};
        for (const [path, fn] of Object.entries(validateOption)) {
          if (typeof fn === 'function') {
            const error = (fn as (value: unknown, values: T) => unknown)(getByPath(currentValues, path), currentValues);
            if (typeof error === 'string' && error) result = setByPathImmutable(result, path, error);
            else if (error === true) result = setByPathImmutable(result, path, true);
          }
        }
      }
      return result ?? {};
    },
    [],
  );

  const validateForChange = useCallback(
    (nextValues: T) => {
      const options = inputRef.current;
      if (!options.validate) return;
      const shouldValidateOnChange = options.validateInputOnChange;
      if (!shouldValidateOnChange) return;
      const apply = () => setErrorsState(runValidation(nextValues));
      if (options.validateDebounce) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = window.setTimeout(apply, options.validateDebounce);
      } else {
        apply();
      }
    },
    [runValidation],
  );

  const setFieldValue = useCallback(
    (path: string, value: unknown, options?: boolean | { forceUpdate?: boolean; touched?: boolean }) => {
      const validate = typeof options === 'boolean' ? options : true;
      setValuesState((current) => {
        const resolvedValue =
          typeof value === 'function' ? (value as (previous: unknown) => unknown)(getByPath(current, path)) : value;
        const next = setByPathImmutable(current, path, resolvedValue);
        inputRef.current.onValuesChange?.(next, current);
        if (validate) validateForChange(next);
        return next;
      });
      setTouched((current) => ({ ...current, [path]: true }));
    },
    [validateForChange],
  );

  // Notify watch() subscribers when watched fields change.
  if (prevValuesRef.current !== null && prevValuesRef.current !== values) {
    const previous = prevValuesRef.current;
    for (const [path, subscribers] of watchersRef.current) {
      const nextValue = getByPath(values, path);
      const prevValue = getByPath(previous, path);
      if (!Object.is(nextValue, prevValue)) {
        for (const subscriber of subscribers) {
          try { subscriber({ value: nextValue, previousValue: prevValue, field: path, touched: Boolean((touched as Record<string, unknown>)[path]) }); } catch { /* ignore subscriber errors */ }
        }
      }
    }
  }
  prevValuesRef.current = values;

  const form: UseFormReturnType<T, P> = useMemo<UseFormReturnType<T, P>>(() => {
    const clearErrorAtPath = (currentErrors: FormErrors, path: string) => deleteByPathImmutable(currentErrors, path);

    return {
      values,
      errors,
      touched,
      setFieldValue,
      getInputProps: (path: string, options?: GetInputPropsOptions): FormInputProps => {
        const rawValue = getByPath(values, path);
        const error = getByPath(errors, path);
        const onChange = (eventOrValue: unknown) => {
          let newValue: unknown = eventOrValue;
          if (eventOrValue && typeof eventOrValue === 'object' && 'target' in (eventOrValue as Record<string, unknown>)) {
            const target = (eventOrValue as React.ChangeEvent<HTMLInputElement>).target;
            if (options?.type === 'checkbox') newValue = target.checked;
            else if (target && 'value' in target) newValue = target.value;
          } else if (options?.type === 'checkbox' && typeof eventOrValue === 'boolean') {
            newValue = eventOrValue;
          }
          setFieldValue(path, newValue);
        };
        const props: Record<string, unknown> = { onChange, error: options?.withError === false ? undefined : (error as string | undefined) };
        if (options?.type === 'checkbox') {
          props.checked = Boolean(rawValue);
        } else if (options?.type === 'radio') {
          props.checked = rawValue === options.value;
          props.value = options.value;
        } else {
          props.value = rawValue;
        }
        const enhance = inputRef.current.enhanceGetInputProps;
        return (enhance ? enhance({ form, field: path, action: { name: 'getInputProps', options }, props }) : props) as FormInputProps;
      },
      getValues: () => values,
      getTransformedValues: () => {
        const transform = inputRef.current.transformValues;
        return (transform ? transform(structuredCloneLoose(values)) : values) as P;
      },
      setValues: (nextValues, validate) => {
        setValuesState((current) => {
          const next = typeof nextValues === 'function' ? (nextValues as (c: T) => T)(current) : (nextValues as T);
          inputRef.current.onValuesChange?.(next, current);
          if (validate ?? true) validateForChange(next);
          return next;
        });
      },
      setFieldError: (path, error) => {
        setErrorsState((current) => setByPathImmutable(current, path, error || undefined) as FormErrors);
      },
      setErrors: (nextErrors) => setErrorsState(nextErrors ?? {}),
      clearErrors: (...paths) =>
        setErrorsState((current) => (paths.length ? paths.reduce((acc, path) => clearErrorAtPath(acc, path), current) : {})),
      clearFieldError: (path) => setErrorsState((current) => clearErrorAtPath(current, path)),
      reset: (resetValues) => {
        const next = resetValues ?? initialRef.current;
        window.clearTimeout(debounceRef.current);
        setValuesState(structuredCloneLoose(next) as T);
        initialRef.current = structuredCloneLoose(next) as T;
        setErrorsState({});
        setTouched({});
      },
      resetDirty: (nextValues) => {
        const next = nextValues ?? values;
        initialRef.current = structuredCloneLoose(next) as T;
      },
      resetField: (path) => {
        setFieldValue(path, getByPath(initialRef.current, path));
      },
      initialize: (nextValues) => {
        initialRef.current = structuredCloneLoose(nextValues) as T;
        setValuesState(structuredCloneLoose(nextValues) as T);
        setErrorsState({});
        setTouched({});
      },
      setInitialValues: (nextValues) => {
        initialRef.current = structuredCloneLoose(nextValues) as T;
        setValuesState(structuredCloneLoose(nextValues) as T);
      },
      insertListItem: (path, item, index) => {
        keyCounters.current.set(path, (keyCounters.current.get(path) ?? 0) + 1);
        setValuesState((current) => {
          const list = [...((getByPath(current, path) as unknown[]) ?? [])];
          list.splice(index ?? list.length, 0, item);
          return setByPathImmutable(current, path, list);
        });
      },
      removeListItem: (path, index) => {
        keyCounters.current.set(path, (keyCounters.current.get(path) ?? 0) + 1);
        setValuesState((current) => {
          const list = [...((getByPath(current, path) as unknown[]) ?? [])];
          list.splice(index, 1);
          return setByPathImmutable(current, path, list);
        });
      },
      reorderListItem: (path, from, to) => {
        setValuesState((current) => {
          const list = [...((getByPath(current, path) as unknown[]) ?? [])];
          const [moved] = list.splice(from, 1);
          list.splice(to, 0, moved);
          return setByPathImmutable(current, path, list);
        });
      },
      validate: () => {
        const validationErrors = runValidation(values);
        setErrorsState(validationErrors);
        return { hasErrors: hasErrorsDeep(validationErrors), errors: validationErrors };
      },
      validateFieldValue: (path) => {
        const validationErrors = runValidation(values);
        const error = getByPath(validationErrors, path);
        return { hasError: error !== undefined && error !== false && error !== '', error };
      },
      isDirty: (path) => (path ? !deepEqual(getByPath(values, path), getByPath(initialRef.current, path)) : !deepEqual(values, initialRef.current)),
      isValid: (path?: string) => {
        const validationErrors = runValidation(values);
        if (path) return getByPath(validationErrors, path) === undefined;
        return !hasErrorsDeep(validationErrors);
      },
      isTouched: (path) => (path ? Boolean(touched[path]) : Object.keys(touched).length > 0),
      key: (path) => {
        const counter = keyCounters.current.get(path) ?? 0;
        const value = getByPath(values, path);
        let fingerprint = '';
        try {
          fingerprint = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '');
        } catch {
          fingerprint = '';
        }
        return `${path}-${counter}-${fingerprint}`;
      },
      getInitialValues: () => initialRef.current,
      watch: (path: string, callback: (payload: FormWatchPayload) => void) => {
        let subscribers = watchersRef.current.get(path);
        if (!subscribers) {
          subscribers = new Set();
          watchersRef.current.set(path, subscribers);
        }
        subscribers.add(callback);
        return () => { subscribers.delete(callback); };
      },
      onSubmit: (handler, validationFailure) => (event) => {
        event?.preventDefault?.();
        window.clearTimeout(debounceRef.current);
        const validationErrors = runValidation(values);
        setErrorsState(validationErrors);
        if (hasErrorsDeep(validationErrors)) {
          validationFailure?.(validationErrors, values);
          return;
        }
        const transformed = (inputRef.current.transformValues ? inputRef.current.transformValues(structuredCloneLoose(values)) : values) as P;
        handler(transformed, event);
      },
    };
  }, [values, errors, touched, setFieldValue, runValidation, validateForChange]);

  return form;
}
