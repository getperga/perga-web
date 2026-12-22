import { createContext } from 'react';

import type { NotesFolderResponseDTO, NoteMetaDTO } from '@api/notes';
import type { PlannerItemContentDTO } from '@api/planner';

const MAX_SUGGESTIONS = 10;
const UNTITLED_NOTE_LABEL = 'Untitled Note';
export const UNAVAILABLE_NOTE_LABEL = 'Unavailable note';

export interface PlannerNote {
  id: number;
  title: string;
  folderPath: string;
}

export const indexPlannerNotes = (
  rootFolder: NotesFolderResponseDTO | null,
  recentNoteMetadata: NoteMetaDTO[],
) => {
  const notesById = new Map<number, PlannerNote>();
  const collectNotesFromFolder = (folder: NotesFolderResponseDTO, folderNames: string[]) => {
    for (const { id, title } of folder.notes) {
      notesById.set(id, {
        id,
        title: title || UNTITLED_NOTE_LABEL,
        folderPath: folderNames.join(' › '),
      });
    }
    for (const subfolder of folder.subfolders) {
      collectNotesFromFolder(subfolder, [...folderNames, subfolder.name]);
    }
  };

  if (rootFolder) {
    collectNotesFromFolder(rootFolder, []);
  }

  const recentNotes = recentNoteMetadata.flatMap(({ id }) => {
    const note = notesById.get(id);
    return note ? [note] : [];
  });
  return { notesById, recentNotes };
};

export const PlannerNotesContext = createContext(indexPlannerNotes(null, []));

export const suggestNotes = (noteIndex: ReturnType<typeof indexPlannerNotes>, query: string) => {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return noteIndex.recentNotes;
  }

  const notesMatchingTitleStart: PlannerNote[] = [];
  const notesMatchingElsewhereInTitle: PlannerNote[] = [];
  for (const note of noteIndex.notesById.values()) {
    const titleMatchIndex = note.title.toLowerCase().indexOf(normalizedQuery);
    if (titleMatchIndex === 0) {
      notesMatchingTitleStart.push(note);
      if (notesMatchingTitleStart.length === MAX_SUGGESTIONS) {
        break;
      }
    } else if (titleMatchIndex > 0 && notesMatchingElsewhereInTitle.length < MAX_SUGGESTIONS) {
      notesMatchingElsewhereInTitle.push(note);
    }
  }
  return [...notesMatchingTitleStart, ...notesMatchingElsewhereInTitle].slice(0, MAX_SUGGESTIONS);
};

// API offsets count Unicode code points. The browser uses UTF-16 positions.
export const splitTextAndNoteIds = ({ text, note_links }: PlannerItemContentDTO) => {
  if (!note_links?.length) {
    return [text];
  }

  const codePoints = Array.from(text);
  const textAndNoteIds: (string | number)[] = [];
  let textStartOffset = 0;
  for (const link of note_links) {
    textAndNoteIds.push(codePoints.slice(textStartOffset, link.offset).join(''), link.note_id);
    textStartOffset = link.offset + 1;
  }
  textAndNoteIds.push(codePoints.slice(textStartOffset).join(''));
  return textAndNoteIds;
};
