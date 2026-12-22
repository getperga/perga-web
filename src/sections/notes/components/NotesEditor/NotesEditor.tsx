import React, { useState, useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import type { NoteDTO } from '@api/notes';
import { cleanEditorHTML } from '@common/utils/string_utils';
import { NoteFile } from '@notes/components/NotesEditor/extensions/noteFile';
import { NoteFind } from '@notes/components/NotesEditor/extensions/noteFind.ts';
import { NoteImage } from '@notes/components/NotesEditor/extensions/noteImage';
import {
  NoteLink,
  openLinkOnModifierClick,
} from '@notes/components/NotesEditor/extensions/noteLink';
import { NoteList } from '@notes/components/NotesEditor/extensions/noteList';
import { NotesEditorFindBar } from '@notes/components/NotesEditor/NotesEditorFindBar/NotesEditorFindBar';
import { NotesEditorMenuBar } from '@notes/components/NotesEditor/NotesEditorMenuBar/NotesEditorMenuBar';
import {
  NOTE_ATTACHMENT_ACCEPT,
  NOTE_IMAGE_ACCEPT,
  useNoteAttachmentUpload,
} from '@notes/components/NotesEditor/useNoteAttachmentUpload';
import { useNotesDebounceUpdate } from '@notes/components/NotesEditor/useNotesDebounceUpdate';
import { useNotesFind } from '@notes/components/NotesEditor/useNotesFind';
import { useNotesEditorHotkeys } from '@notes/components/NotesEditor/useNotesEditorHotkeys';
import '@notes/components/NotesEditor/notes_editor.css';
import { useNotes } from '@notes/context';

interface NotesEditorProps {
  note: NoteDTO | null;
  onUpdate: (id: number, title: string | undefined, body: string | undefined) => Promise<void>;
}

export const NotesEditor: React.FC<NotesEditorProps> = ({ note, onUpdate }) => {
  const {
    trashItemIds,
    mobileNavigation,
    focusTrigger,
    titleFocusNoteId,
    clearTitleFocusRequest,
    findInputFocusNoteId,
    clearFindInputFocusRequest,
    findQueryTrigger,
    canOpenPreviousNote,
    canOpenNextNote,
    openPreviousNote,
    openNextNote,
    handleSetNotePinned,
  } = useNotes();
  const isInTrash = note?.id ? trashItemIds.noteIds.includes(note.id) : false;
  const noteId = note?.id;

  const [title, setTitle] = useState(note?.title || '');
  const titleInputRef = useRef<HTMLInputElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const lastSyncedNoteIdRef = useRef<number | undefined>(undefined);
  const { debounceUpdate } = useNotesDebounceUpdate({
    selectedNote: note,
    onUpdate,
  });

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          link: false,
        }),
        Placeholder.configure({
          placeholder: 'Start writing...',
        }),
        NoteLink.configure({
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
        }),
        TaskList,
        TaskItem.configure({
          nested: true,
        }),
        NoteFind,
        NoteList,
        NoteImage,
        NoteFile,
      ],
      content: note?.body || '',
      onUpdate: () => {
        handleBodyChange();
      },
      editorProps: {
        handleClick: (_view, _pos, event) => openLinkOnModifierClick(event),
        attributes: {
          class: `flex-1 w-full bg-transparent border-none focus:outline-none focus:ring-0 text-text-main resize-none placeholder:text-text-main/30 leading-relaxed overflow-y-auto min-h-0 md:min-h-[200px] ${
            isInTrash ? 'opacity-50' : ''
          }`,
        },
      },
      editable: !isInTrash,
    },
    [noteId],
  );

  const noteTitle = note?.title;
  const noteBody = note?.body;
  const { uploadAttachments, isUploading, uploadError } = useNoteAttachmentUpload(
    editor,
    isInTrash ? undefined : noteId,
  );

  // sync external changes to editor
  useEffect(() => {
    // useEditor can replace an unmounted instance before this effect runs.
    // wait for its live replacement before marking the note as synchronized.
    if (!editor || editor.isDestroyed) {
      return;
    }

    // each note gets a new editor and its own undo history
    if (lastSyncedNoteIdRef.current !== noteId) {
      lastSyncedNoteIdRef.current = noteId;
      setTitle(noteTitle || '');
    }
  }, [noteId, noteTitle, editor]);

  useEffect(() => {
    if (editor && !editor.isDestroyed) {
      editor.setEditable(!isInTrash, false);
    }
  }, [editor, isInTrash]);

  // focus editor when focusTrigger changes
  useEffect(() => {
    if (focusTrigger > 0 && editor && !editor.isDestroyed) {
      editor.commands.focus('start');
    }
  }, [focusTrigger, editor]);

  // A newly created note is loaded asynchronously, so wait for its id before focusing the title.
  useEffect(() => {
    if (noteId === titleFocusNoteId && titleInputRef.current) {
      titleInputRef.current.focus();
      clearTitleFocusRequest(noteId);
    }
  }, [noteId, titleFocusNoteId, clearTitleFocusRequest]);

  const {
    isFindBarOpen,
    findQuery,
    findMatchCount,
    findCurrentIndex,
    findInputRef,
    toggleFindBar,
    closeFindBar,
    handleFindQueryChange,
    handleFindNext,
    handleFindPrev,
  } = useNotesFind({
    editor,
    noteId,
    noteBody,
    lastSyncedNoteIdRef,
    findQueryTrigger,
  });

  useEffect(() => {
    if (noteId === findInputFocusNoteId && isFindBarOpen && findInputRef.current) {
      findInputRef.current.focus();
      findInputRef.current.select();
      clearFindInputFocusRequest(noteId);
    }
  }, [noteId, findInputFocusNoteId, isFindBarOpen, findInputRef, clearFindInputFocusRequest]);

  const handleTitleChange = (newTitle: string) => {
    setTitle(newTitle);
    debounceUpdate(newTitle, undefined);
  };

  const handleAttachmentFiles = (files: File[], position?: number) => {
    if (lastSyncedNoteIdRef.current === noteId) {
      void uploadAttachments(files, position);
    }
  };

  const handleAttachmentSelection = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    handleAttachmentFiles(files);
  };

  const handleAttachmentPaste = (event: React.ClipboardEvent) => {
    const files = Array.from(event.clipboardData.files);
    if (files.length) {
      event.preventDefault();
      event.stopPropagation();
      handleAttachmentFiles(files);
    }
  };

  const handleAttachmentDrop = (event: React.DragEvent) => {
    const files = Array.from(event.dataTransfer.files);
    if (files.length) {
      event.preventDefault();
      event.stopPropagation();
      const position = editor?.view.posAtCoords({
        left: event.clientX,
        top: event.clientY,
      });
      handleAttachmentFiles(files, position?.pos);
    }
  };

  const handleBodyChange = () => {
    if (!editor) {
      return;
    }

    const newBody = cleanEditorHTML(editor.getHTML());
    debounceUpdate(undefined, newBody);
  };

  const { handleEditorKeyDown } = useNotesEditorHotkeys({
    noteId,
    canOpenPreviousNote,
    canOpenNextNote,
    openPreviousNote,
    openNextNote,
    toggleFindBar,
  });

  if (!note) {
    return (
      <div className="flex items-center justify-center h-full text-text-main/40">
        <p>Select a note to edit</p>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col h-full p-4 md:p-6 space-y-3 md:space-y-4 overflow-hidden"
      onKeyDown={handleEditorKeyDown}
    >
      <div className="flex items-center gap-2">
        {mobileNavigation ? (
          <button
            type="button"
            onClick={mobileNavigation.showFolders}
            aria-label="Back to folders"
            title="Back to folders"
            className="-ml-2 -my-1.5 grid size-11 shrink-0 place-items-center rounded text-text-main active:bg-bg-hover"
          >
            <ChevronLeft size={24} aria-hidden="true" />
          </button>
        ) : (
          <div className="flex shrink-0">
            <button
              type="button"
              onClick={openPreviousNote}
              disabled={!canOpenPreviousNote}
              title="Previous note (Alt+Left)"
              aria-label="Previous note"
              aria-keyshortcuts="Alt+ArrowLeft"
              className="p-1 rounded text-text-muted hover:bg-bg-hover hover:text-text-main transition-colors disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={openNextNote}
              disabled={!canOpenNextNote}
              title="Next note (Alt+Right)"
              aria-label="Next note"
              aria-keyshortcuts="Alt+ArrowRight"
              className="p-1 rounded text-text-muted hover:bg-bg-hover hover:text-text-main transition-colors disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        )}
        <input
          ref={titleInputRef}
          type="text"
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="Note title"
          className={`min-w-0 flex-1 text-2xl font-bold bg-transparent border-none focus:outline-none focus:ring-0 text-text-main placeholder:text-text-main/30 ${
            isInTrash ? 'opacity-50' : ''
          }`}
        />
      </div>
      <NotesEditorMenuBar
        editor={editor}
        isMobile={!!mobileNavigation}
        onFindClick={toggleFindBar}
        isPinned={note.is_pinned}
        isInTrash={isInTrash}
        onPinClick={
          isInTrash ? undefined : () => void handleSetNotePinned(note.id, !note.is_pinned)
        }
        onAttachFileClick={isInTrash ? undefined : () => attachmentInputRef.current?.click()}
        onInsertImageClick={isInTrash ? undefined : () => imageInputRef.current?.click()}
        isUploadingAttachment={isUploading}
      />
      <input
        key={`image-${noteId}`}
        ref={imageInputRef}
        type="file"
        aria-label="Image picker"
        accept={NOTE_IMAGE_ACCEPT}
        multiple
        hidden
        onChange={handleAttachmentSelection}
      />
      <input
        key={`file-${noteId}`}
        ref={attachmentInputRef}
        type="file"
        aria-label="Attachment picker"
        accept={NOTE_ATTACHMENT_ACCEPT}
        multiple
        hidden
        onChange={handleAttachmentSelection}
      />
      {isUploading && (
        <div role="status" className="text-sm text-text-muted">
          Uploading attachments…
        </div>
      )}
      {uploadError && (
        <div role="alert" className="text-sm text-text-main">
          {uploadError}
        </div>
      )}
      {isFindBarOpen && (
        <NotesEditorFindBar
          query={findQuery}
          matchCount={findMatchCount}
          currentIndex={findCurrentIndex}
          inputRef={findInputRef}
          onQueryChange={handleFindQueryChange}
          onNext={handleFindNext}
          onPrev={handleFindPrev}
          onClose={closeFindBar}
        />
      )}
      <EditorContent
        editor={editor}
        onPasteCapture={handleAttachmentPaste}
        onDropCapture={handleAttachmentDrop}
        className="flex-1 overflow-hidden flex flex-col"
      />
    </div>
  );
};
