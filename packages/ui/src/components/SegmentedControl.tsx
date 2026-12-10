import { useRef, type KeyboardEvent } from 'react';
import { cx } from '../cx.js';

export interface SegmentedOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedControlProps<T extends string> {
  readonly label: string;
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly direction: 'rtl' | 'ltr';
  readonly name: string;
}

/**
 * A radio group rendered as segments. Arrow keys move in the reading direction, so the "next"
 * option is to the left in Persian (WAI-ARIA radio group pattern).
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  direction,
  name,
}: SegmentedControlProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const forward = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const backward = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    let next: number;
    if (event.key === forward || event.key === 'ArrowDown') next = (index + 1) % options.length;
    else if (event.key === backward || event.key === 'ArrowUp')
      next = (index - 1 + options.length) % options.length;
    else return;
    event.preventDefault();
    const option = options[next];
    if (option) {
      onChange(option.value);
      refs.current[next]?.focus();
    }
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-ui border border-input bg-surface p-1"
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            role="radio"
            name={name}
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => move(event, index)}
            className={cx(
              'min-h-11 rounded-[calc(var(--radius)-0.25rem)] px-4 font-medium transition',
              selected ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-surface-raised',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
