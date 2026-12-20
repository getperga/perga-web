import React, { useCallback, useState, useRef, useEffect } from 'react';
import { Copy, FolderInput, Pin, PinOff } from 'lucide-react';

import type { NoteMetaDTO, NotesExportTypeDTO, NotesExportTargetDTO } from '@api/notes';
import { Dropdown, DropdownItem, DropdownSubmenu } from '@common/components/Dropdown';
import { Icon } from '@common/components/Icon';
import { useNotes } from '@notes/context';
import { useMoveToFolderItems } from '@notes/hooks/useMoveToFolderItems';

interface FoldersNoteProps {
  note: NoteMetaDTO;
  onRename: (id: number, title: string) => Promise<void>;
  onMoveToTrash: (id: number) => Promise<void>;
  onExport: (type: NotesExportTypeDTO, target: NotesExportTargetDTO, id: number) => Promise<void>;
  onSelect: (id: number) => void;
  isSelected?: boolean;
  className?: string;
}

export const NotesFoldersNote = ({
  note,
  onRename,
  onMoveToTrash,
  onExport,
  onSelect,
  isSelected = false,
  className = '',
}: FoldersNoteProps) => {
  const {
    rootFolder,
    trashItemIds,
    focusEditor,
    handleSetNotePinned,
    handleDuplicateNote,
    handleMoveNote,
    mobileNavigation,
  } = useNotes();
  const isInTrash = trashItemIds.noteIds.includes(note.id);
  const moveNote = useCallback(
    (folderId: number) => void handleMoveNote(note.id, folderId),
    [handleMoveNote, note.id],
  );
  const moveToFolderItems = useMoveToFolderItems({
    rootFolder,
    currentFolderId: note.folder_id,
    onMove: moveNote,
  });

  const [isEditing, setIsEditing] = useState(false);
  const [renameValue, setRenameValue] = useState(note.title || '');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRenameValue(note.title || '');
  }, [note.title]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isEditing]);

  const handleSelect = () => {
    if (mobileNavigation && isEditing) {
      return;
    }
    onSelect(note.id);
    focusEditor();
  };

  const handleRenameSubmit = async () => {
    if (renameValue !== note.title) {
      await onRename(note.id, renameValue);
    }
    setIsEditing(false);
  };

  const handleRenameClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      void handleRenameSubmit();
    } else if (e.key === 'Escape') {
      setIsEditing(false);
      setRenameValue(note.title || '');
    }
  };

  const onDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData('dragType', 'note');
    e.dataTransfer.setData('dragId', note.id.toString());
  };

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={handleSelect}
      className={`mb-1 flex items-center justify-between hover:bg-bg-hover rounded text-text-main cursor-pointer group ${isSelected ? 'bg-bg-hover' : ''} ${className}`}
    >
      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleRenameSubmit}
          className="flex-1 bg-transparent border-none focus:outline-none focus:ring-0 p-2"
        />
      ) : (
        <div className={`flex items-center flex-1 p-2 max-w-4/5 ${isInTrash ? 'opacity-50' : ''}`}>
          <Icon name="note" size="16" fill="currentColor" className="mr-2 opacity-70 shrink-0" />
          <span className="truncate">{note.title || 'Untitled Note'}</span>
        </div>
      )}

      <Dropdown
        buttonIcon={<Icon name="dots" size={20} className="h-6 w-6" />}
        buttonTitle="Note actions"
        buttonClassName="flex min-h-11 min-w-11 items-center justify-center p-2 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
        dropdownClassName="w-40"
      >
        {!isInTrash && (
          <DropdownItem onClick={() => void handleSetNotePinned(note.id, !note.is_pinned)}>
            {note.is_pinned ? (
              <PinOff size={14} className="mr-2 h-4 w-4" />
            ) : (
              <Pin size={14} className="mr-2 h-4 w-4" />
            )}
            {note.is_pinned ? 'Unpin' : 'Pin'}
          </DropdownItem>
        )}
        <DropdownItem onClick={handleRenameClick}>
          <Icon name="edit" size={14} className="h-4 w-4 mr-2" /> Rename
        </DropdownItem>
        {!isInTrash && (
          <DropdownItem onClick={() => void handleDuplicateNote(note.id)}>
            <Copy size={14} className="mr-2 h-4 w-4" /> Duplicate
          </DropdownItem>
        )}
        {!isInTrash && rootFolder && (
          <DropdownSubmenu
            label={
              <>
                <FolderInput size={14} className="mr-2 h-4 w-4" /> Move to…
              </>
            }
            items={moveToFolderItems}
          />
        )}
        <DropdownSubmenu
          label={
            <>
              <Icon name="download" size={14} className="h-4 w-4 mr-2" /> Export
            </>
          }
          items={(['markdown', 'html', 'pdf'] as const).map((type) => ({
            key: type,
            label: type === 'html' ? 'HTML' : `${type[0].toUpperCase()}${type.slice(1)}`,
            className: 'pl-10',
            onClick: () => void onExport(type, 'single_note', note.id),
          }))}
        />
        <DropdownItem
          onClick={(e) => {
            e.stopPropagation();
            void onMoveToTrash(note.id);
          }}
        >
          <Icon name="trash" size={14} className="h-4 w-4 mr-2" /> Move to Trash
        </DropdownItem>
      </Dropdown>
    </div>
  );
};
