import { baseKeymap } from '@tiptap/pm/commands';
import { history, undo, redo } from '@tiptap/pm/history';
import { keymap } from '@tiptap/pm/keymap';
import { Schema, type Node } from '@tiptap/pm/model';
import { EditorState, Plugin, TextSelection } from '@tiptap/pm/state';

import type { PlannerItemContentDTO, PlannerNoteLinkDTO } from '@api/planner';
import { ITEM_TEXT_MAX_LENGTH } from '@planner/const';

import { splitTextAndNoteIds, UNAVAILABLE_NOTE_LABEL, type PlannerNote } from './plannerNotes';

const plannerEditorSchema = new Schema({
  nodes: {
    doc: { content: 'inline*' },
    text: { group: 'inline' },
    note: {
      group: 'inline',
      inline: true,
      atom: true,
      selectable: false,
      attrs: { id: {}, title: {} },
      toDOM: (node) => {
        return [
          'span',
          { class: 'text-link underline underline-offset-2', contenteditable: 'false' },
          node.attrs.title,
        ];
      },
      leafText: (node) => {
        return node.attrs.title;
      },
    },
  },
});

const createNoteLinkNode = (id: number, title: string) => {
  return plannerEditorSchema.node('note', { id, title });
};

export const serializePlannerItemContent = (doc: Node): PlannerItemContentDTO => {
  let text = '';
  const noteLinks: PlannerNoteLinkDTO[] = [];

  doc.forEach((node) => {
    if (node.isText) {
      text += node.text;
      return;
    }
    noteLinks.push({ offset: Array.from(text).length, note_id: node.attrs.id });
    text += '@';
  });

  return { text, note_links: noteLinks };
};

export const createPlannerEditorState = (
  item: PlannerItemContentDTO,
  notesById: Map<number, PlannerNote>,
) => {
  const editorNodes = splitTextAndNoteIds(item).flatMap((textOrNoteId) => {
    if (typeof textOrNoteId === 'number') {
      return [
        createNoteLinkNode(
          textOrNoteId,
          notesById.get(textOrNoteId)?.title ?? UNAVAILABLE_NOTE_LABEL,
        ),
      ];
    }
    return textOrNoteId ? [plannerEditorSchema.text(textOrNoteId)] : [];
  });
  const doc = plannerEditorSchema.node('doc', null, editorNodes);

  return EditorState.create({
    doc,
    selection: TextSelection.atEnd(doc),
    plugins: [
      history(),
      keymap({ 'Mod-z': undo, 'Mod-Shift-z': redo, 'Mod-y': redo }),
      keymap(baseKeymap),
      new Plugin({
        filterTransaction: (transaction) => {
          return (
            !transaction.docChanged ||
            Array.from(transaction.doc.textBetween(0, transaction.doc.content.size, '', '@'))
              .length <= ITEM_TEXT_MAX_LENGTH
          );
        },
      }),
    ],
  });
};

export const getNoteQueryAtCursor = ({ doc, selection }: EditorState) => {
  if (!selection.empty) {
    return null;
  }

  const textBeforeCursor = doc.textBetween(0, selection.from, '', '\uFFFC');
  const queryMatch = /(?:^|[\s([{])@([^@\uFFFC\n]*)$/u.exec(textBeforeCursor);
  if (!queryMatch) {
    return null;
  }

  const query = queryMatch[1];
  return { query, from: selection.from - query.length - 1, to: selection.from };
};

export const createNoteLinkTransaction = (state: EditorState, note: PlannerNote) => {
  const queryMatch = getNoteQueryAtCursor(state);
  if (!queryMatch) {
    return null;
  }

  const transaction = state.tr.replaceWith(
    queryMatch.from,
    queryMatch.to,
    createNoteLinkNode(note.id, note.title),
  );
  return transaction.setSelection(TextSelection.create(transaction.doc, queryMatch.from + 1));
};
