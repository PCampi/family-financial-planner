import { useState } from 'react';
import { resolveNumberInputChange, resolveNumberInputCommit } from './numberInput';

export interface NumberFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly decimals?: number;
  readonly disabled?: boolean;
  readonly hint?: string;
  readonly onChange: (value: number) => void;
}

function InputHint({ hint }: { readonly hint?: string }) {
  return hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null;
}

function applyOptionalUpdate(nextValue: number | null, onChange: (value: number) => void): void {
  if (nextValue !== null) {
    onChange(nextValue);
  }
}

function commitOnEnter(key: string, raw: string, commit: (value: string) => void): void {
  if (key === 'Enter') {
    commit(raw);
  }
}

export function NumberField({
  id,
  label,
  value,
  min,
  max,
  step,
  decimals = 0,
  disabled = false,
  hint,
  onChange,
}: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = (raw: string): void => {
    setDraft(null);
    applyOptionalUpdate(resolveNumberInputCommit(raw, value, min, max, decimals), onChange);
  };

  const handleChange = (raw: string): void => {
    const { nextDraft, committedValue } = resolveNumberInputChange(raw, min, max, decimals);
    setDraft(nextDraft);
    applyOptionalUpdate(committedValue, onChange);
  };

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft ?? String(value)}
        disabled={disabled}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => commitOnEnter(event.key, event.currentTarget.value, commit)}
        className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:bg-slate-100 disabled:text-slate-400"
      />
      <InputHint hint={hint} />
    </div>
  );
}
