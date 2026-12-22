import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '@common/components/Icon';

import type { PlannerNote } from './plannerNotes';

interface NoteSuggestionsProps {
  id: string;
  anchorElement: HTMLElement;
  suggestedNotes: PlannerNote[];
  activeSuggestionIndex: number;
  hasQuery: boolean;
  onSelectNote: (note: PlannerNote) => void;
}

const ANCHOR_GAP = 4;
const VIEWPORT_MARGIN = 8;
const MAX_MENU_HEIGHT = 264;

export const NoteSuggestions = ({
  id,
  anchorElement,
  suggestedNotes,
  activeSuggestionIndex,
  hasQuery,
  onSelectNote,
}: NoteSuggestionsProps) => {
  const suggestionListRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const menu = suggestionListRef.current;
    if (!menu) {
      return;
    }

    const viewport = window.visualViewport;
    const updateMenuPosition = () => {
      const anchorRect = anchorElement.getBoundingClientRect();
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
      menu.hidden = anchorRect.bottom < viewportTop || anchorRect.top > viewportBottom;
      const spaceAbove = anchorRect.top - viewportTop - ANCHOR_GAP - VIEWPORT_MARGIN;
      const spaceBelow = viewportBottom - anchorRect.bottom - ANCHOR_GAP - VIEWPORT_MARGIN;
      const shouldOpenAbove =
        spaceBelow < Math.min(menu.scrollHeight, MAX_MENU_HEIGHT) && spaceAbove > spaceBelow;
      menu.style.maxHeight = `${Math.max(0, Math.min(MAX_MENU_HEIGHT, shouldOpenAbove ? spaceAbove : spaceBelow))}px`;
      menu.style.left = `${Math.max(VIEWPORT_MARGIN, Math.min(anchorRect.left, window.innerWidth - menu.offsetWidth - VIEWPORT_MARGIN))}px`;
      menu.style.top = `${shouldOpenAbove ? anchorRect.top - menu.offsetHeight - ANCHOR_GAP : anchorRect.bottom + ANCHOR_GAP}px`;
    };
    updateMenuPosition();
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    viewport?.addEventListener('resize', updateMenuPosition);
    viewport?.addEventListener('scroll', updateMenuPosition);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
      viewport?.removeEventListener('resize', updateMenuPosition);
      viewport?.removeEventListener('scroll', updateMenuPosition);
    };
  }, [anchorElement, suggestedNotes]);

  useLayoutEffect(() => {
    suggestionListRef.current?.children[activeSuggestionIndex]?.scrollIntoView?.({
      block: 'nearest',
    });
  }, [activeSuggestionIndex, suggestedNotes]);

  return createPortal(
    <div
      ref={suggestionListRef}
      id={id}
      role="listbox"
      aria-label="Notes"
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      className="fixed z-50 w-72 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded border border-border-main bg-bg-main p-1 text-text-main shadow-lg"
    >
      {!suggestedNotes.length && (
        <div role="status" className="px-2 py-1 text-sm text-text-main/70">
          {hasQuery ? 'No notes found' : 'Type a note title'}
        </div>
      )}
      {suggestedNotes.map((note, index) => {
        return (
          <div
            key={note.id}
            role="option"
            id={`${id}-${index}`}
            aria-selected={activeSuggestionIndex === index}
            className={`flex items-center rounded cursor-pointer p-2 text-sm hover:bg-bg-hover ${activeSuggestionIndex === index ? 'bg-bg-hover' : ''}`}
            onClick={() => {
              onSelectNote(note);
            }}
          >
            <Icon name="note" size={20} fill="currentColor" className="mr-2 opacity-70 shrink-0" />
            <div className="min-w-0">
              <div className="truncate">{note.title}</div>
              {note.folderPath && (
                <div className="truncate text-xs text-text-muted">{note.folderPath}</div>
              )}
            </div>
          </div>
        );
      })}
    </div>,
    document.body,
  );
};
