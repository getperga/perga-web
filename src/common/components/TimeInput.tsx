import React, { useLayoutEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';

const timeColumns = [
  { label: 'Hours', unit: 'h', count: 24 },
  { label: 'Minutes', unit: 'm', count: 60 },
];

interface TimeInputProps {
  id: string;
  label: string;
  min?: string;
  isInline?: boolean;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}

export const TimeInput: React.FC<TimeInputProps> = ({
  id,
  label,
  min,
  isInline,
  value,
  disabled,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const isExpanded = isOpen && !disabled;
  const parts = (value || '00:00').split(':');

  useLayoutEffect(() => {
    if (!isExpanded) {
      return;
    }

    popupRef.current?.querySelectorAll<HTMLInputElement>('input:checked').forEach((option) => {
      option.scrollIntoView?.({ block: 'nearest' });
    });
  }, [isExpanded]);

  const closePicker = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsOpen(false);
        }
      }}
      onKeyDown={(event) => {
        const isConfirming =
          event.key === 'Enter' && popupRef.current?.contains(event.target as Node);
        if (isExpanded && (event.key === 'Escape' || isConfirming)) {
          event.preventDefault();
          event.stopPropagation();
          closePicker();
        }
      }}
    >
      <div className="relative">
        <input
          id={id}
          type="time"
          required
          min={min}
          value={value}
          disabled={disabled}
          onFocus={() => {
            setIsOpen(false);
          }}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className="w-full border border-border-main rounded bg-bg-main py-1.5 pl-2 pr-8 text-text-main text-sm scheme-light dark:scheme-dark [&::-webkit-calendar-picker-indicator]:hidden"
        />
        <button
          ref={triggerRef}
          type="button"
          aria-label={label}
          aria-expanded={isExpanded}
          disabled={disabled}
          onClick={(event) => {
            event.currentTarget.focus();
            setIsOpen(!isOpen);
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted rounded focus-visible:outline-2 focus-visible:outline-blue-500"
        >
          <Clock size={16} aria-hidden="true" />
        </button>
      </div>
      {isExpanded && (
        <div
          ref={popupRef}
          className={`${isInline ? 'ml-auto' : 'absolute right-0 top-full'} z-20 mt-1 flex w-32 rounded border border-border-main bg-bg-main text-sm text-text-main shadow-lg`}
        >
          {timeColumns.map(({ label, unit, count }, column) => {
            return (
              <div key={label} role="radiogroup" aria-label={label} className="flex-1">
                <div aria-hidden="true" className="pt-2 pb-1 text-center text-xs text-text-muted">
                  {unit}
                </div>
                <div className="max-h-56 max-md:max-h-[min(14rem,40dvh)] overflow-y-auto overscroll-contain pb-1">
                  {Array.from({ length: count }, (_, index) => {
                    const part = String(index).padStart(2, '0');
                    return (
                      <label
                        key={part}
                        className="relative block cursor-pointer py-2 text-center tabular-nums hover:bg-bg-hover has-disabled:opacity-40 has-checked:bg-bg-hover has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-blue-500"
                      >
                        <input
                          disabled={
                            !!min &&
                            (column === 0 ? part < min.slice(0, 2) : `${parts[0]}:${part}` < min)
                          }
                          type="radio"
                          name={`${id}-${label}`}
                          checked={parts[column] === part}
                          onClick={(event) => {
                            if (column === 1 && event.detail > 0) {
                              closePicker();
                            }
                          }}
                          onChange={() => {
                            onChange(column === 0 ? `${part}:${parts[1]}` : `${parts[0]}:${part}`);
                          }}
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                        {part}
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
