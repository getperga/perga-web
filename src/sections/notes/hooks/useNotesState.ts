import { useState, useEffect, useCallback, useMemo, useRef } from 'react';

import type {
  NotesFolderResponseDTO,
  NoteDTO,
  NoteMetaDTO,
  NotesExportTypeDTO,
  NotesExportTargetDTO,
} from '@api/notes';
import {
  getFolders,
  createFolder,
  updateFolder,
  getNote,
  createNote,
  updateNote,
  emptyTrash,
  exportNotes,
  importNotes,
  reorderPinnedNotes,
} from '@api/notes';
import { REFRESH_EVENT } from '@common/events';
import { useToast } from '@common/contexts/toast/useToast';
import { downloadFile } from '@common/utils/download_utils';
import Storage from '@common/utils/storage';
import { StorageKeys } from '@common/utils/storage_keys';
import { NOTES_DEFAULT_EXTENSION, NOTES_EXTENSION_MAP } from '@notes/const';
import { NotesTrashItemIds, PinnedNote } from '@notes/types.ts';
import { saveNoteFindQueryToStorage } from '@notes/utils';

const NOTES_HISTORY_LIMIT = 50;
const RECENT_NOTES_LIMIT = 10;

interface NotesHistoryState {
  ids: number[];
  index: number;
}

interface UseNotesStateOptions {
  loadSelectedNote?: boolean;
  isMobileNotes?: boolean;
}

const getNotesHistoryFromStorage = (): number[] => {
  const notesHistory = Storage.getJSON<unknown>(StorageKeys.NotesHistory, []);
  if (!Array.isArray(notesHistory)) {
    return [];
  }

  const seenNoteIds = new Set<number>();
  return notesHistory
    .filter((noteId): noteId is number => Number.isInteger(noteId) && noteId > 0)
    .reverse()
    .filter((noteId) => {
      if (seenNoteIds.has(noteId)) {
        return false;
      }
      seenNoteIds.add(noteId);
      return true;
    })
    .reverse()
    .slice(-NOTES_HISTORY_LIMIT);
};

export const useNotesState = ({
  loadSelectedNote = true,
  isMobileNotes = false,
}: UseNotesStateOptions = {}) => {
  const { showError } = useToast();
  const [rootFolder, setRootFolder] = useState<NotesFolderResponseDTO | null>(null);
  const [trashFolder, setTrashFolder] = useState<NotesFolderResponseDTO | null>(null);
  const [trashItemIds, setTrashItemIds] = useState<NotesTrashItemIds>({
    folderIds: [],
    noteIds: [],
  });
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(() => {
    const saved = Storage.get(StorageKeys.NotesSelectedNoteId);
    const parsed = saved ? Number.parseInt(saved, 10) : Number.NaN;
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  });
  const [notesHistoryState, setNotesHistoryState] = useState<NotesHistoryState>(() => {
    let noteIds = getNotesHistoryFromStorage();
    let index = selectedNoteId === null ? noteIds.length - 1 : noteIds.lastIndexOf(selectedNoteId);

    if (selectedNoteId !== null && index === -1) {
      noteIds = [...noteIds, selectedNoteId].slice(-NOTES_HISTORY_LIMIT);
      index = noteIds.length - 1;
    }

    return { ids: noteIds, index };
  });
  const selectedNoteIdRef = useRef(selectedNoteId);
  const selectedNoteRequest = useRef<AbortController | null>(null);
  const pendingNoteSaves = useRef(new Map<number, Promise<void>>());
  const notesHistoryRef = useRef(notesHistoryState);
  const [selectedNote, setSelectedNote] = useState<NoteDTO | null>(null);
  const [isBrowsingFolders, setIsBrowsingFolders] = useState(false);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [titleFocusNoteId, setTitleFocusNoteId] = useState<number | null>(null);
  const [findInputFocusNoteId, setFindInputFocusNoteId] = useState<number | null>(null);
  const [findQueryTrigger, setFindQueryTrigger] = useState(0);

  useEffect(() => {
    if (!isMobileNotes) {
      setIsBrowsingFolders(false);
    }
  }, [isMobileNotes]);

  const saveNotesHistory = useCallback((nextHistory: NotesHistoryState) => {
    notesHistoryRef.current = nextHistory;
    setNotesHistoryState(nextHistory);
  }, []);

  const selectNote = useCallback(
    (noteId: number | null) => {
      if (noteId === null) {
        selectedNoteIdRef.current = null;
        setSelectedNoteId(null);
        return;
      }

      const currentHistory = notesHistoryRef.current;
      if (currentHistory.ids[currentHistory.index] !== noteId) {
        const previousIds = currentHistory.ids
          .slice(0, currentHistory.index + 1)
          .filter((historyNoteId) => historyNoteId !== noteId);
        const ids = [...previousIds, noteId].slice(-NOTES_HISTORY_LIMIT);
        saveNotesHistory({ ids, index: ids.length - 1 });
      }

      selectedNoteIdRef.current = noteId;
      setSelectedNoteId(noteId);
      // selecting the same note again also closes the mobile folder tree
      setIsBrowsingFolders(false);
    },
    [saveNotesHistory],
  );

  const openNote = useCallback(
    async (noteId: number, signal: AbortSignal) => {
      const pendingSave = pendingNoteSaves.current.get(noteId);
      if (pendingSave) {
        await pendingSave;
      }
      if (signal.aborted) {
        return;
      }

      const response = await getNote(noteId, signal);
      if (signal.aborted) {
        return;
      }

      selectedNoteRequest.current?.abort();
      selectNote(noteId);
      setSelectedNote(response.data);
    },
    [selectNote],
  );

  const openPreviousNote = useCallback(() => {
    const currentHistory = notesHistoryRef.current;
    if (currentHistory.index <= 0) {
      return;
    }

    const index = currentHistory.index - 1;
    const noteId = currentHistory.ids[index] ?? null;
    saveNotesHistory({ ...currentHistory, index });
    selectedNoteIdRef.current = noteId;
    setSelectedNoteId(noteId);
  }, [saveNotesHistory]);

  const openNextNote = useCallback(() => {
    const currentHistory = notesHistoryRef.current;
    if (currentHistory.index >= currentHistory.ids.length - 1) {
      return;
    }

    const index = currentHistory.index + 1;
    const noteId = currentHistory.ids[index] ?? null;
    saveNotesHistory({ ...currentHistory, index });
    selectedNoteIdRef.current = noteId;
    setSelectedNoteId(noteId);
  }, [saveNotesHistory]);

  const fetchFolders = useCallback(async () => {
    try {
      const response = await getFolders();
      setRootFolder(response.data.root_folder);
      setTrashFolder(response.data.trash_folder);
    } catch (error) {
      console.error('Error fetching notes folders:', error);
    }
  }, []);

  const handleMoveFolderToTrash = useCallback(
    async (folderId: number) => {
      if (!trashFolder) {
        return;
      }

      try {
        await updateFolder(folderId, { parent_id: trashFolder.id });
        await fetchFolders();
      } catch (error) {
        console.error('Error moving folder to trash:', error);
      }
    },
    [fetchFolders, trashFolder],
  );

  const handleRenameFolder = useCallback(
    async (folderId: number, name: string) => {
      try {
        await updateFolder(folderId, { name });
        await fetchFolders();
      } catch (error) {
        console.error('Error renaming folder:', error);
      }
    },
    [fetchFolders],
  );

  const handleCreateFolder = useCallback(
    async (name: string, parentId: number) => {
      try {
        await createFolder({ name, parent_id: parentId });
        await fetchFolders();
      } catch (error) {
        console.error('Error creating folder:', error);
      }
    },
    [fetchFolders],
  );

  const handleCreateNote = useCallback(
    async (folderId: number) => {
      try {
        const response = await createNote({ body: '', folder_id: folderId });
        selectNote(response.data.id);
        setTitleFocusNoteId(response.data.id);
        await fetchFolders();
      } catch (error) {
        console.error('Error creating note:', error);
      }
    },
    [fetchFolders, selectNote],
  );

  const handleDuplicateNote = useCallback(
    async (noteId: number) => {
      try {
        const sourceNoteResponse = await getNote(noteId);
        const sourceNote = sourceNoteResponse.data;
        const response = await createNote({
          folder_id: sourceNote.folder_id,
          title: `${sourceNote.title} (copy)`,
          body: sourceNote.body,
        });

        selectNote(response.data.id);
        await fetchFolders();
      } catch (error) {
        console.error('Error duplicating note:', error);
        showError('Failed to duplicate note, please try again');
      }
    },
    [fetchFolders, selectNote, showError],
  );

  const handleMoveNoteToTrash = useCallback(
    async (noteId: number) => {
      if (!trashFolder) {
        return;
      }

      try {
        await updateNote(noteId, { folder_id: trashFolder.id });
        await fetchFolders();
      } catch (error) {
        console.error('Error moving note to trash:', error);
      }
    },
    [fetchFolders, trashFolder],
  );

  const handleEmptyTrash = useCallback(async () => {
    try {
      await emptyTrash();

      if (selectedNoteId && trashItemIds.noteIds.includes(selectedNoteId)) {
        selectNote(null);
      }

      await fetchFolders();
    } catch (error) {
      console.error('Error emptying trash:', error);
    }
  }, [fetchFolders, selectedNoteId, selectNote, trashItemIds.noteIds]);

  const handleMoveFolder = useCallback(
    async (folderId: number, parentId: number) => {
      try {
        await updateFolder(folderId, { parent_id: parentId });
        await fetchFolders();
      } catch (error) {
        console.error('Error moving folder:', error);
      }
    },
    [fetchFolders],
  );

  const handleMoveNote = useCallback(
    async (noteId: number, folderId: number) => {
      try {
        await updateNote(noteId, { folder_id: folderId });
        await fetchFolders();
      } catch (error) {
        console.error('Error moving note:', error);
      }
    },
    [fetchFolders],
  );

  const handleRenameNote = useCallback(
    async (noteId: number, title: string) => {
      try {
        await updateNote(noteId, { title });
        await fetchFolders();
      } catch (error) {
        console.error('Error renaming note:', error);
      }
    },
    [fetchFolders],
  );

  const handleSetNotePinned = useCallback(
    async (noteId: number, isPinned: boolean) => {
      const findNote = (folder: NotesFolderResponseDTO | null): NoteMetaDTO | undefined => {
        if (!folder) {
          return undefined;
        }

        const note = folder.notes.find((candidate) => candidate.id === noteId);
        if (note) {
          return note;
        }

        for (const subfolder of folder.subfolders) {
          const nestedNote = findNote(subfolder);
          if (nestedNote) {
            return nestedNote;
          }
        }

        return undefined;
      };

      const isNewPin = isPinned && !findNote(rootFolder)?.is_pinned;
      const updatePinnedState = (folder: NotesFolderResponseDTO): NotesFolderResponseDTO => ({
        ...folder,
        notes: folder.notes.map((note) => {
          if (note.id === noteId) {
            return { ...note, is_pinned: isPinned, pin_index: isPinned ? 0 : null };
          }
          if (isNewPin && note.is_pinned) {
            return { ...note, pin_index: (note.pin_index ?? 0) + 1 };
          }
          return note;
        }),
        subfolders: folder.subfolders.map(updatePinnedState),
      });
      const previousRootFolder = rootFolder;
      const previousSelectedNote = selectedNote;

      setRootFolder((currentFolder) =>
        currentFolder ? updatePinnedState(currentFolder) : currentFolder,
      );
      setSelectedNote((currentNote) => {
        if (currentNote?.id === noteId) {
          return { ...currentNote, is_pinned: isPinned, pin_index: isPinned ? 0 : null };
        }
        if (isNewPin && currentNote?.is_pinned) {
          return { ...currentNote, pin_index: (currentNote.pin_index ?? 0) + 1 };
        }
        return currentNote;
      });

      try {
        const response = await updateNote(noteId, { is_pinned: isPinned });
        if (selectedNoteIdRef.current === noteId) {
          setSelectedNote(response.data);
        }

        await fetchFolders();
      } catch (error) {
        console.error('Error updating pinned note state:', error);
        setRootFolder(previousRootFolder);
        setSelectedNote(previousSelectedNote);
        showError('Failed to update pinned note, please try again');
      }
    },
    [fetchFolders, rootFolder, selectedNote, showError],
  );

  const handleUpdateNote = useCallback(
    async (noteId: number, title: string | undefined, body: string | undefined) => {
      const save = async () => {
        try {
          const response = await updateNote(noteId, { title, body });
          if (selectedNoteIdRef.current === noteId) {
            setSelectedNote((current) => {
              return current?.id === noteId ? response.data : current;
            });
          }
          await fetchFolders();
        } catch (error) {
          console.error('Error updating note:', error);
          showError('Failed to save note');
        }
      };

      // preserve the order of body edits, including undo while a save is in progress
      const previous = pendingNoteSaves.current.get(noteId);
      const request = previous ? previous.then(save, save) : save();
      pendingNoteSaves.current.set(noteId, request);
      try {
        await request;
      } finally {
        if (pendingNoteSaves.current.get(noteId) === request) {
          pendingNoteSaves.current.delete(noteId);
        }
      }
    },
    [fetchFolders, showError],
  );

  const handleExportNotes = useCallback(
    async (
      exportType: NotesExportTypeDTO,
      exportTarget: NotesExportTargetDTO,
      exportTargetId?: number | null,
    ) => {
      try {
        const response = await exportNotes({
          export_type: exportType,
          export_target: exportTarget,
          export_target_id: exportTargetId,
        });

        const contentDisposition = response.headers['content-disposition'] as string;
        let filename = '';
        if (contentDisposition) {
          const filenameStarMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
          if (filenameStarMatch?.[1]) {
            filename = decodeURIComponent(filenameStarMatch[1]);
          } else {
            const filenameMatch = contentDisposition.match(/filename=([^;]+)/);
            if (filenameMatch?.[1]) {
              filename = filenameMatch[1].replace(/['"]/g, '').trim();
            }
          }
        }

        if (!filename) {
          // generate filename as a fallback
          const extension = NOTES_EXTENSION_MAP[exportType] || NOTES_DEFAULT_EXTENSION;
          filename = `notes_export_${new Date().getTime()}.${extension}`;
        }

        downloadFile(response.data as Blob, filename);
      } catch (error) {
        console.error('Error exporting notes:', error);
      }
    },
    [],
  );

  const handleImportNotes = useCallback(
    async (files: File[], folderId?: number) => {
      try {
        const response = await importNotes(files, folderId);
        await fetchFolders();
        return response.data;
      } catch (error) {
        console.error('Error importing notes:', error);
        throw error;
      }
    },
    [fetchFolders],
  );

  const handleReorderPinnedNotes = useCallback(
    async (noteIds: number[]) => {
      const indexes = new Map(noteIds.map((noteId, index) => [noteId, index]));
      const updateIndexes = (folder: NotesFolderResponseDTO): NotesFolderResponseDTO => ({
        ...folder,
        notes: folder.notes.map((note) =>
          indexes.has(note.id) ? { ...note, pin_index: indexes.get(note.id) ?? null } : note,
        ),
        subfolders: folder.subfolders.map(updateIndexes),
      });
      const previousRootFolder = rootFolder;
      const previousSelectedNote = selectedNote;

      setRootFolder((currentFolder) =>
        currentFolder ? updateIndexes(currentFolder) : currentFolder,
      );
      setSelectedNote((currentNote) =>
        currentNote && indexes.has(currentNote.id)
          ? { ...currentNote, pin_index: indexes.get(currentNote.id) ?? null }
          : currentNote,
      );

      try {
        await reorderPinnedNotes({ note_ids: noteIds });
      } catch (error) {
        console.error('Error reordering pinned notes:', error);
        setRootFolder(previousRootFolder);
        setSelectedNote(previousSelectedNote);
        showError('Failed to reorder pinned notes, please try again');
      }
    },
    [rootFolder, selectedNote, showError],
  );

  // initial fetch for folders
  useEffect(() => {
    void fetchFolders();
  }, [fetchFolders]);

  // fetch selected note
  useEffect(() => {
    if (!loadSelectedNote || !selectedNoteId) {
      setSelectedNote(null);
      return;
    }

    const requestController = new AbortController();
    selectedNoteRequest.current = requestController;
    const loadNote = async () => {
      const pendingSave = pendingNoteSaves.current.get(selectedNoteId);
      if (pendingSave) {
        await pendingSave;
      }
      if (requestController.signal.aborted) {
        return;
      }

      const response = await getNote(selectedNoteId, requestController.signal);
      if (!requestController.signal.aborted) {
        setSelectedNote(response.data);
      }
    };
    void loadNote().catch((error) => {
      if (!requestController.signal.aborted) {
        console.error('Error fetching note content:', error);
        if (isMobileNotes) {
          selectNote(null);
          showError('Could not open this note. Please try again.');
        }
      }
    });

    return () => {
      requestController.abort();
      if (selectedNoteRequest.current === requestController) {
        selectedNoteRequest.current = null;
      }
    };
  }, [loadSelectedNote, selectedNoteId, isMobileNotes, selectNote, showError]);

  useEffect(() => {
    if (!trashFolder) {
      return;
    }

    const folderIds: number[] = [];
    const noteIds: number[] = [];

    const collectIds = (folder: NotesFolderResponseDTO) => {
      folder.subfolders.forEach((subfolder) => {
        folderIds.push(subfolder.id);
        collectIds(subfolder);
      });
      folder.notes.forEach((note) => {
        noteIds.push(note.id);
      });
    };

    collectIds(trashFolder);

    setTrashItemIds({ folderIds, noteIds });
  }, [trashFolder]);

  // save selectedNoteId to localStorage
  useEffect(() => {
    if (selectedNoteId) {
      Storage.set(StorageKeys.NotesSelectedNoteId, selectedNoteId.toString());
    } else {
      Storage.remove(StorageKeys.NotesSelectedNoteId);
    }
  }, [selectedNoteId]);

  useEffect(() => {
    Storage.setJSON(StorageKeys.NotesHistory, notesHistoryState.ids);
  }, [notesHistoryState.ids]);

  // Refresh listener
  useEffect(() => {
    const handler = () => {
      void fetchFolders();
    };
    window.addEventListener(REFRESH_EVENT, handler);
    return () => {
      window.removeEventListener(REFRESH_EVENT, handler);
    };
  }, [fetchFolders]);

  const focusEditor = useCallback(() => {
    if (isMobileNotes) {
      // keep the mobile keyboard closed until the user taps the note
      return;
    }
    // change trigger number to focus on every note title click
    setFocusTrigger((prev) => prev + 1);
  }, [isMobileNotes]);

  const clearTitleFocusRequest = useCallback((noteId: number) => {
    setTitleFocusNoteId((pendingNoteId) => (pendingNoteId === noteId ? null : pendingNoteId));
  }, []);

  const clearFindInputFocusRequest = useCallback((noteId: number) => {
    setFindInputFocusNoteId((pendingNoteId) => (pendingNoteId === noteId ? null : pendingNoteId));
  }, []);

  const openNoteFromSearch = useCallback(
    (noteId: number, query: string) => {
      saveNoteFindQueryToStorage(noteId, query);
      selectNote(noteId);
      setFindInputFocusNoteId(noteId);
      setFindQueryTrigger((prev) => prev + 1);
    },
    [selectNote],
  );

  const recentNotes = useMemo(() => {
    const notesById = new Map<number, NoteMetaDTO>();
    const collectNotes = (folder: NotesFolderResponseDTO | null) => {
      if (!folder) {
        return;
      }
      folder.notes.forEach((note) => notesById.set(note.id, note));
      folder.subfolders.forEach(collectNotes);
    };

    collectNotes(rootFolder);
    collectNotes(trashFolder);

    const seenNoteIds = new Set<number>();
    return [...notesHistoryState.ids]
      .reverse()
      .filter((noteId) => {
        if (seenNoteIds.has(noteId)) {
          return false;
        }
        seenNoteIds.add(noteId);
        return true;
      })
      .map((noteId) => notesById.get(noteId))
      .filter((note): note is NoteMetaDTO => note !== undefined)
      .slice(0, RECENT_NOTES_LIMIT);
  }, [notesHistoryState.ids, rootFolder, trashFolder]);

  const pinnedNotes = useMemo(() => {
    if (!rootFolder) {
      return [];
    }

    const result: PinnedNote[] = [];
    const collectPinnedNotes = (folder: NotesFolderResponseDTO, folderPath: string[]) => {
      folder.notes.forEach((note) => {
        if (note.is_pinned) {
          result.push({ ...note, folderPath });
        }
      });
      folder.subfolders.forEach((subfolder) => {
        collectPinnedNotes(subfolder, [...folderPath, subfolder.name]);
      });
    };

    collectPinnedNotes(rootFolder, []);
    return result.sort((first, second) => {
      const firstIndex = first.pin_index ?? Number.MAX_SAFE_INTEGER;
      const secondIndex = second.pin_index ?? Number.MAX_SAFE_INTEGER;
      return (
        firstIndex - secondIndex || Date.parse(second.updated_dt) - Date.parse(first.updated_dt)
      );
    });
  }, [rootFolder]);

  return {
    mobileNavigation: isMobileNotes
      ? {
          isShowingFolders: isBrowsingFolders || selectedNoteId === null,
          showFolders: () => {
            setIsBrowsingFolders(true);
          },
        }
      : undefined,
    rootFolder,
    trashFolder,
    handleCreateFolder,
    handleRenameFolder,
    handleMoveFolder,
    handleMoveFolderToTrash,
    handleCreateNote,
    handleDuplicateNote,
    handleRenameNote,
    handleSetNotePinned,
    handleUpdateNote,
    handleMoveNote,
    handleMoveNoteToTrash,
    handleEmptyTrash,
    handleExportNotes,
    handleImportNotes,
    handleReorderPinnedNotes,
    setSelectedNoteId: selectNote,
    recentNotes,
    pinnedNotes,
    canOpenPreviousNote: notesHistoryState.index > 0,
    canOpenNextNote: notesHistoryState.index < notesHistoryState.ids.length - 1,
    openPreviousNote,
    openNextNote,
    focusEditor,
    focusTrigger,
    titleFocusNoteId,
    clearTitleFocusRequest,
    findInputFocusNoteId,
    clearFindInputFocusRequest,
    selectedNote,
    selectedNoteId,
    trashItemIds,
    openNoteFromSearch,
    findQueryTrigger,
    openNote,
  };
};
