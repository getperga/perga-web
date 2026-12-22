import { TextSelection } from '@tiptap/pm/state';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { NoteMetaDTO, NotesFolderResponseDTO } from '@api/notes';
import { formatDateForDisplay } from '@common/utils/date_utils';
import PlannerAgendaItem from '@planner/components/PlannerAgendas/PlannerAgendaItem/PlannerAgendaItem';
import PlannerDayItem from '@planner/components/PlannerDay/PlannerDayItem/PlannerDayItem';
import { ITEM_TEXT_MAX_LENGTH } from '@planner/const';

import {
  createNoteLinkTransaction,
  createPlannerEditorState,
  getNoteQueryAtCursor,
  serializePlannerItemContent,
} from './plannerEditor';
import { indexPlannerNotes, PlannerNotesContext } from './plannerNotes';

const createTestNote = (id: number, title: string): NoteMetaDTO => {
  return { id, title, folder_id: 1, updated_dt: '', is_pinned: false };
};
const projectNote = createTestNote(1, 'Проект сайта');
const programNote = createTestNote(2, 'Программа');
const rootFolder: NotesFolderResponseDTO = {
  id: 1,
  parent_id: null,
  folder_type: 'root',
  name: 'Notes',
  notes: [projectNote],
  subfolders: [
    {
      id: 2,
      parent_id: 1,
      folder_type: 'regular',
      name: 'Work',
      notes: [programNote],
      subfolders: [],
    },
  ],
};
const noteIndex = indexPlannerNotes(rootFolder, [
  programNote,
  createTestNote(7, 'In trash'),
  projectNote,
]);
const emptyItem = { id: -1, text: '', index: -1, state: 'todo' as const };
const day = '2026-05-01';

const pasteText = (input: HTMLElement, text: string) => {
  fireEvent.paste(input, {
    clipboardData: {
      getData: () => {
        return text;
      },
    },
  });
};

afterEach(cleanup);

describe('Planner note links', () => {
  it('offers recent notes, filters by title and saves multiple links once', () => {
    const updateItemMock = vi.fn();
    render(
      <PlannerNotesContext.Provider value={noteIndex}>
        <PlannerDayItem item={{ ...emptyItem, day }} onUpdateItem={updateItemMock} />
      </PlannerNotesContext.Provider>,
    );
    const input = screen.getByRole('combobox');
    input.focus();
    pasteText(input, '📌 @');
    expect(
      screen.getAllByRole('option').map((option) => {
        return option.textContent;
      }),
    ).toEqual(['ПрограммаWork', 'Проект сайта']);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input.textContent).toBe('📌 Проект сайта');
    expect(updateItemMock).not.toHaveBeenCalled();
    pasteText(input, ' + @ГРА');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    const option = screen.getByRole('option');
    fireEvent.mouseDown(option);
    fireEvent.click(option);
    expect(input.textContent).toBe('📌 Проект сайта + Программа');
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    expect(updateItemMock).toHaveBeenCalledExactlyOnceWith(-1, {
      text: '📌 @ + @',
      note_links: [
        { offset: 2, note_id: 1 },
        { offset: 6, note_id: 2 },
      ],
    });
    expect(input.textContent).toBe('');
  });

  it('handles mobile Enter without a keydown, even without recent notes', () => {
    const updateItemMock = vi.fn();
    render(
      <PlannerNotesContext.Provider value={indexPlannerNotes(rootFolder, [])}>
        <PlannerAgendaItem item={{ ...emptyItem, agenda_id: 12 }} onUpdateItem={updateItemMock} />
      </PlannerNotesContext.Provider>,
    );
    const input = screen.getByRole('combobox');
    input.focus();
    pasteText(input, '@');
    expect(screen.getByText('Type a note title')).toBeDefined();
    pasteText(input, 'xyz');
    expect(screen.getByText('No notes found')).toBeDefined();
    fireEvent.keyDown(input, { key: 'Escape' });
    pasteText(input, ' @прое');
    const pressMobileEnter = () => {
      fireEvent(
        input,
        new InputEvent('beforeinput', {
          inputType: 'insertParagraph',
          cancelable: true,
          bubbles: true,
        }),
      );
    };
    pressMobileEnter();
    expect(input.textContent).toBe('@xyz Проект сайта');
    pressMobileEnter();
    expect(updateItemMock).toHaveBeenCalledExactlyOnceWith(-1, {
      text: '@xyz @',
      note_links: [{ offset: 5, note_id: 1 }],
    });
  });

  it('keeps email addresses and dismissed queries literal in agenda items', () => {
    const updateItemMock = vi.fn();
    render(
      <PlannerNotesContext.Provider value={noteIndex}>
        <PlannerAgendaItem item={{ ...emptyItem, agenda_id: 12 }} onUpdateItem={updateItemMock} />
      </PlannerNotesContext.Provider>,
    );
    const input = screen.getByRole('combobox');
    input.focus();
    pasteText(input, 'test@про');
    expect(screen.queryByRole('listbox')).toBeNull();
    pasteText(input, ' @про');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.blur(input);
    expect(updateItemMock).toHaveBeenCalledExactlyOnceWith(-1, {
      text: 'test@про @про',
      note_links: [],
    });
  });

  it('opens the linked note by id and edits the surrounding text separately', () => {
    const updateItemMock = vi.fn();
    const item = {
      ...emptyItem,
      id: 5,
      agenda_id: 12,
      text: 'Read @',
      note_links: [{ offset: 5, note_id: 1 }],
    };
    const createAgendaItemRow = (title: string) => {
      return (
        <MemoryRouter>
          <PlannerNotesContext.Provider
            value={indexPlannerNotes({ ...rootFolder, notes: [createTestNote(1, title)] }, [])}
          >
            <PlannerAgendaItem item={item} onUpdateItem={updateItemMock} />
          </PlannerNotesContext.Provider>
        </MemoryRouter>
      );
    };
    const { rerender } = render(createAgendaItemRow('Original'));
    expect(screen.getByRole('link').textContent).toBe('Original');
    rerender(createAgendaItemRow('Renamed'));
    const link = screen.getByRole('link');
    expect(link.textContent).toBe('Renamed');
    expect(link.getAttribute('href')).toBe('/notes/1/');
    fireEvent.click(link);
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.click(screen.getByText('Read'));
    const input = screen.getByRole('combobox');
    pasteText(input, ' today');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(updateItemMock).toHaveBeenCalledExactlyOnceWith(5, {
      text: 'Read @ today',
      note_links: item.note_links,
    });
  });

  it('copies linked agenda items to days with their note IDs', () => {
    const copyToDayMock = vi.fn();
    const itemContent = { text: 'Read @', note_links: [{ offset: 5, note_id: 1 }] };
    const today = new Date();
    render(
      <MemoryRouter>
        <PlannerNotesContext.Provider value={noteIndex}>
          <PlannerAgendaItem
            item={{ ...emptyItem, ...itemContent, agenda_id: 12, id: 5 }}
            onUpdateItem={vi.fn()}
            onCopyToDay={copyToDayMock}
            selectedDate={today}
          />
        </PlannerNotesContext.Provider>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Extra actions' }));
    fireEvent.click(screen.getByText('Copy'));
    fireEvent.click(screen.getByText(formatDateForDisplay(today, true)));
    expect(copyToDayMock).toHaveBeenCalledExactlyOnceWith(expect.any(Date), itemContent);
  });

  it('replaces only the query at the cursor and shifts links after an edit', () => {
    const item = { text: 'See @ and @', note_links: [{ offset: 10, note_id: 2 }] };
    let state = createPlannerEditorState(item, noteIndex.notesById);
    state = state.apply(
      state.tr.setSelection(TextSelection.create(state.doc, 5)).insertText('проект с'),
    );
    expect(getNoteQueryAtCursor(state)?.query).toBe('проект с');
    state = state.apply(createNoteLinkTransaction(state, noteIndex.notesById.get(1)!)!);
    state = state.apply(state.tr.insertText('📌 ', 0));
    expect(serializePlannerItemContent(state.doc)).toEqual({
      text: '📌 See @ and @',
      note_links: [
        { offset: 6, note_id: 1 },
        { offset: 12, note_id: 2 },
      ],
    });
    state = state.apply(state.tr.delete(7, 8));
    expect(serializePlannerItemContent(state.doc)).toEqual({
      text: '📌 See  and @',
      note_links: [{ offset: 11, note_id: 2 }],
    });
  });

  it('counts a link as one character at the item length limit', () => {
    const text = 'x'.repeat(ITEM_TEXT_MAX_LENGTH - 2) + ' @';
    let state = createPlannerEditorState({ text }, noteIndex.notesById);
    state = state.apply(createNoteLinkTransaction(state, noteIndex.notesById.get(1)!)!);
    state = state.apply(state.tr.insertText('x'));
    expect(serializePlannerItemContent(state.doc)).toEqual({
      text,
      note_links: [{ offset: ITEM_TEXT_MAX_LENGTH - 1, note_id: 1 }],
    });
  });
});
