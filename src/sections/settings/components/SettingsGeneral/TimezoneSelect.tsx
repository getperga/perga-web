import React, { useEffect, useRef, useState } from 'react';

import { Icon } from '@common/components/Icon';

const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const timezoneIntl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
const timezones = [
  ...new Set(['UTC', browserTimezone, ...(timezoneIntl.supportedValuesOf?.('timeZone') ?? [])]),
].sort();

interface TimezoneSelectProps {
  id: string;
  value: string;
  disabled: boolean;
  savedTimezone: string | null;
  onChange: (value: string) => void;
}

export const TimezoneSelect: React.FC<TimezoneSelectProps> = ({
  id,
  value,
  disabled,
  savedTimezone,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const activeOptionRef = useRef<HTMLDivElement>(null);
  const options = [...new Set([savedTimezone ?? '', ...timezones])].filter((zone) => {
    return (
      zone &&
      zone.toLowerCase().replace(/_/g, ' ').includes(query.toLowerCase().replace(/_/g, ' '))
    );
  });
  const listId = `${id}-options`;
  const isExpanded = isOpen && !disabled;

  useEffect(() => {
    if (isExpanded) {
      activeOptionRef.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [activeIndex, isExpanded]);

  const handleOpen = () => {
    if (isOpen) {
      return;
    }

    setQuery('');
    setActiveIndex(-1);
    setIsOpen(true);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setIsOpen(false);
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      handleOpen();
      setActiveIndex((index) => {
        if (!options.length) {
          return -1;
        }

        if (event.key === 'ArrowDown') {
          return Math.min(index + 1, options.length - 1);
        }

        return index < 0 ? options.length - 1 : Math.max(index - 1, 0);
      });

      return;
    }

    if (event.key === 'Enter' && isExpanded) {
      event.preventDefault();
      if (activeIndex >= 0 && options[activeIndex]) {
        onChange(options[activeIndex]);
      }
      setIsOpen(false);
    }
  };

  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isExpanded}
        aria-controls={listId}
        aria-activedescendant={
          isExpanded && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined
        }
        autoComplete="off"
        value={value}
        required
        disabled={disabled}
        onFocus={handleOpen}
        onClick={handleOpen}
        onBlur={() => {
          setIsOpen(false);
        }}
        onChange={(event) => {
          onChange(event.target.value);
          setQuery(event.target.value);
          setActiveIndex(-1);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        className="border border-border-main rounded w-full bg-bg-main py-1.5 pl-2 pr-8 text-text-main text-sm"
      />
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-text-muted">
        <Icon name="rightChevron" size={16} className={isExpanded ? '-rotate-90' : 'rotate-90'} />
      </span>
      {isExpanded && (
        <div
          id={listId}
          role="listbox"
          aria-label="Timezones"
          className="absolute left-0 top-full z-20 mt-1 max-h-56 max-md:max-h-[min(14rem,40dvh)] w-full overflow-y-auto overscroll-contain rounded border border-border-main bg-bg-main py-1 text-text-main shadow-lg"
        >
          {options.map((zone, index) => {
            return (
              <div
                key={zone}
                id={`${listId}-${index}`}
                ref={index === activeIndex ? activeOptionRef : undefined}
                role="option"
                aria-selected={zone === value}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  onChange(zone);
                  setIsOpen(false);
                }}
                className={`cursor-pointer break-words px-3 py-2 text-sm hover:bg-bg-hover ${index === activeIndex || zone === value ? 'bg-bg-hover' : ''}`}
              >
                {zone}
              </div>
            );
          })}
          {!options.length && (
            <p className="px-3 py-2 text-sm text-text-muted">No timezones found.</p>
          )}
        </div>
      )}
    </div>
  );
};
