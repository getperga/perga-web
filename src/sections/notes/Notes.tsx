import { TwoPaneLayout } from '@common/components/TwoPaneLayout';
import { StorageKeys } from '@common/utils/storage_keys';
import { NotesFolders } from '@notes/components/NotesFolders/NotesFolders';
import { NotesEditor } from '@notes/components/NotesEditor/NotesEditor';
import { NotesWorkspace } from '@notes/components/NotesWorkspace';
import { PinnedNotesPanel } from '@notes/components/PinnedNotesPanel';
import { useNotes } from '@notes/context';
import { useNoteRoute } from '@notes/hooks/useNoteRoute';

const DEFAULT_LEFT_PANE_WIDTH_PERCENT = 20; // w-1/5
const MIN_LEFT_PANE_WIDTH_PERCENT = 15;
const MAX_LEFT_PANE_WIDTH_PERCENT = 30;

const Notes = () => {
  const { selectedNote, selectedNoteId, handleUpdateNote, mobileNavigation } = useNotes();
  const isOpeningNote = useNoteRoute();

  if (isOpeningNote) {
    return (
      <div role="status" className="p-4 text-text-muted">
        Opening note…
      </div>
    );
  }

  if (mobileNavigation) {
    const { isShowingFolders } = mobileNavigation;
    return (
      <div className="h-[calc(100dvh-4rem)] pb-[env(safe-area-inset-bottom)]">
        <section
          aria-label="Folders"
          hidden={!isShowingFolders}
          className="h-full overflow-y-auto overscroll-contain"
        >
          <NotesFolders />
        </section>
        <section aria-label="Note" hidden={isShowingFolders} className="h-full">
          {selectedNote?.id === selectedNoteId ? (
            <NotesEditor note={selectedNote} onUpdate={handleUpdateNote} />
          ) : (
            <div role="status" className="p-4 text-text-muted">
              Opening note…
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <TwoPaneLayout
      storageKey={StorageKeys.NotesLeftPaneWidth}
      defaultLeftWidthPercent={DEFAULT_LEFT_PANE_WIDTH_PERCENT}
      minLeftWidthPercent={MIN_LEFT_PANE_WIDTH_PERCENT}
      maxLeftWidthPercent={MAX_LEFT_PANE_WIDTH_PERCENT}
      leftPane={<NotesFolders />}
      rightPane={
        <NotesWorkspace
          editor={<NotesEditor note={selectedNote} onUpdate={handleUpdateNote} />}
          pinnedPanel={<PinnedNotesPanel />}
        />
      }
    />
  );
};

export default Notes;
