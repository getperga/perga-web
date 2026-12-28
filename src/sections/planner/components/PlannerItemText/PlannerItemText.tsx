import { EditorView } from '@tiptap/pm/view';
import {
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Link } from 'react-router-dom';

import type { PlannerAgendaItemDTO, PlannerDayItemDTO, PlannerItemContentDTO } from '@api/planner';
import { Icon } from '@common/components/Icon';

import { NoteSuggestions } from './NoteSuggestions';
import {
  createNoteLinkTransaction,
  createPlannerEditorState,
  getNoteQueryAtCursor,
  serializePlannerItemContent,
} from './plannerEditor';
import {
  PlannerNotesContext,
  splitTextAndNoteIds,
  suggestNotes,
  UNAVAILABLE_NOTE_LABEL,
  type PlannerNote,
} from './plannerNotes';

interface PlannerItemTextProps {
  afterText?: React.ReactNode;
  item: PlannerDayItemDTO | PlannerAgendaItemDTO;
  isEditing: boolean;
  setIsEditing: (value: boolean) => void;
  onSave: (itemContent: PlannerItemContentDTO) => void;
}

export const PlannerItemText = (props: PlannerItemTextProps) => {
  const { item, isEditing, setIsEditing } = props;
  const { notesById } = useContext(PlannerNotesContext);
  if (isEditing || item.id === -1) {
    return <PlannerInput {...props} />;
  }

  const isFinished = item.state !== 'todo';
  return (
    <div
      onClick={() => {
        setIsEditing(true);
      }}
      className={`flex-1 min-w-0 cursor-text wrap-anywhere ${'day' in item ? 'px-2' : 'px-1'} ${isFinished ? 'line-through text-text-muted' : 'text-text-main'}`}
    >
      {splitTextAndNoteIds(item).map((textOrNoteId, partIndex) => {
        if (typeof textOrNoteId === 'string') {
          return textOrNoteId;
        }
        const note = notesById.get(textOrNoteId);
        if (!note) {
          return (
            <span key={partIndex} className="text-text-muted">
              {UNAVAILABLE_NOTE_LABEL}
            </span>
          );
        }
        return (
          <Link
            key={partIndex}
            to={`/notes/${note.id}/`}
            title={note.folderPath || note.title}
            draggable={false}
            onClick={(event) => {
              event.stopPropagation();
            }}
            className={`group/note inline-flex max-w-full items-baseline cursor-pointer ${isFinished ? 'line-through' : 'text-link'}`}
          >
            <Icon
              name="note"
              size={16}
              fill="currentColor"
              className="mt-1 mr-0.5 shrink-0 self-start"
            />
            <span className="min-w-0 underline-offset-2 group-hover/note:underline">
              {note.title}
            </span>
          </Link>
        );
      })}
      {props.afterText}
    </div>
  );
};

const PlannerInput = ({ item, isEditing, setIsEditing, onSave }: PlannerItemTextProps) => {
  const noteIndex = useContext(PlannerNotesContext);
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const editorViewRef = useRef<EditorView | null>(null);
  const suggestionListId = useId();
  const [noteQuery, setNoteQuery] = useState<string | null>(null);
  const [requestedSuggestionIndex, setRequestedSuggestionIndex] = useState(0);
  const [isEditorEmpty, setIsEditorEmpty] = useState(!item.text);
  const [initialEditorState] = useState(() => {
    return createPlannerEditorState(item, noteIndex.notesById);
  });
  const dismissedQueryStartRef = useRef<number | null>(null);
  const suggestedNotes = useMemo(() => {
    return noteQuery === null ? [] : suggestNotes(noteIndex, noteQuery);
  }, [noteIndex, noteQuery]);
  const activeSuggestionIndex = Math.min(requestedSuggestionIndex, suggestedNotes.length - 1);
  const isSuggestionListOpen = noteQuery !== null;
  const isDayItem = 'day' in item;
  const placeholder = isDayItem ? 'Jot something...' : 'Plan ahead for the month';
  const isSavingRef = useRef(false);

  useLayoutEffect(() => {
    if (!editorContainerRef.current) {
      return;
    }
    const editorView = new EditorView(editorContainerRef.current, {
      state: initialEditorState,
      attributes: {
        role: 'combobox',
        'aria-label': isEditing ? 'Edit planner item' : placeholder,
        'aria-autocomplete': 'list',
        enterkeyhint: 'done',
        // keep the caret after a note inline despite Tailwind's block display for images
        class:
          'min-h-6 outline-none whitespace-pre-wrap wrap-anywhere [&_.ProseMirror-separator]:inline',
      },
      dispatchTransaction(transaction) {
        const nextEditorState = editorView.state.apply(transaction);
        editorView.updateState(nextEditorState);
        if (transaction.docChanged || transaction.selectionSet) {
          setIsEditorEmpty(!nextEditorState.doc.content.size);
          const queryMatch = getNoteQueryAtCursor(nextEditorState);
          if (queryMatch?.from !== dismissedQueryStartRef.current) {
            dismissedQueryStartRef.current = null;
            setNoteQuery(queryMatch?.query ?? null);
          }
          setRequestedSuggestionIndex(0);
        }
      },
      handleDOMEvents: {
        paste: (editorView, event) => {
          event.preventDefault();
          const pastedText = event.clipboardData?.getData('text/plain').replace(/[\r\n]+/g, ' ');
          if (pastedText) {
            editorView.dispatch(editorView.state.tr.insertText(pastedText));
          }
          return true;
        },
      },
    });
    editorViewRef.current = editorView;
    if (isEditing) {
      editorView.focus();
    }
    return () => {
      editorViewRef.current = null;
      editorView.destroy();
    };
  }, [initialEditorState, isEditing, placeholder]);

  useLayoutEffect(() => {
    const editorElement = editorViewRef.current?.dom;
    if (!editorElement) {
      return;
    }
    editorElement.setAttribute('aria-expanded', String(isSuggestionListOpen));
    if (!isSuggestionListOpen) {
      editorElement.removeAttribute('aria-controls');
      editorElement.removeAttribute('aria-activedescendant');
      return;
    }
    editorElement.setAttribute('aria-controls', suggestionListId);
    if (activeSuggestionIndex < 0) {
      editorElement.removeAttribute('aria-activedescendant');
      return;
    }
    editorElement.setAttribute(
      'aria-activedescendant',
      `${suggestionListId}-${activeSuggestionIndex}`,
    );
  }, [isSuggestionListOpen, suggestionListId, activeSuggestionIndex]);

  const finishEditing = (shouldSave: boolean) => {
    const editorView = editorViewRef.current;
    if (!editorView || isSavingRef.current) {
      return;
    }
    isSavingRef.current = true;
    const hasChanges = !editorView.state.doc.eq(initialEditorState.doc);
    const itemContent = serializePlannerItemContent(editorView.state.doc);
    dismissedQueryStartRef.current = null;
    setNoteQuery(null);
    if (isEditing) {
      setIsEditing(false);
    } else {
      editorView.updateState(initialEditorState);
      setIsEditorEmpty(true);
      isSavingRef.current = false;
    }
    if (shouldSave && hasChanges && itemContent.text.trim()) {
      onSave(itemContent);
    }
  };

  const insertSuggestedNote = (note: PlannerNote) => {
    const editorView = editorViewRef.current;
    if (!editorView) {
      return;
    }
    const transaction = createNoteLinkTransaction(editorView.state, note);
    if (transaction) {
      editorView.dispatch(transaction);
      editorView.focus();
    }
  };

  const insertSuggestionOrSaveItem = () => {
    if (activeSuggestionIndex >= 0) {
      insertSuggestedNote(suggestedNotes[activeSuggestionIndex]);
      return;
    }
    finishEditing(true);
  };

  // some mobile keyboards send a paragraph input without an Enter key event
  useLayoutEffect(() => {
    const editorElement = editorViewRef.current?.dom;
    if (!editorElement) {
      return;
    }
    const handleMobileEnter = (event: InputEvent) => {
      if (event.isComposing || !['insertParagraph', 'insertLineBreak'].includes(event.inputType)) {
        return;
      }
      event.preventDefault();
      insertSuggestionOrSaveItem();
    };
    editorElement.addEventListener('beforeinput', handleMobileEnter);
    return () => {
      editorElement.removeEventListener('beforeinput', handleMobileEnter);
    };
  });

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || editorViewRef.current?.composing) {
      return;
    }
    const key = event.key;
    if (activeSuggestionIndex >= 0 && (key === 'ArrowDown' || key === 'ArrowUp')) {
      event.preventDefault();
      event.stopPropagation();
      setRequestedSuggestionIndex(
        Math.max(
          0,
          Math.min(
            suggestedNotes.length - 1,
            activeSuggestionIndex + (key === 'ArrowDown' ? 1 : -1),
          ),
        ),
      );
      return;
    }
    if (key !== 'Enter' && key !== 'Escape') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (key === 'Escape' && isSuggestionListOpen && editorViewRef.current) {
      dismissedQueryStartRef.current =
        getNoteQueryAtCursor(editorViewRef.current.state)?.from ?? null;
      setNoteQuery(null);
      return;
    }
    if (key === 'Enter') {
      insertSuggestionOrSaveItem();
      return;
    }
    finishEditing(false);
  };

  const inputPadding = isDayItem ? (isEditing ? 'px-2' : 'px-9') : isEditing ? 'px-1' : 'pl-8 pr-1';
  return (
    <div
      className={`relative min-w-0 flex-1 ${inputPadding}`}
      onKeyDownCapture={handleKeyDown}
      onBlur={() => {
        finishEditing(true);
      }}
    >
      {!isEditing && isEditorEmpty && (
        <span className="absolute pointer-events-none text-text-muted truncate max-w-[75%]">
          {placeholder}
        </span>
      )}
      <div ref={editorContainerRef} />
      {isSuggestionListOpen && editorContainerRef.current && (
        <NoteSuggestions
          id={suggestionListId}
          anchorElement={editorContainerRef.current}
          suggestedNotes={suggestedNotes}
          hasQuery={Boolean(noteQuery.trim())}
          activeSuggestionIndex={activeSuggestionIndex}
          onSelectNote={insertSuggestedNote}
        />
      )}
    </div>
  );
};
