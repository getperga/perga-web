export interface NoteMetaDTO {
  id: number;
  folder_id: number;
  title: string;
  updated_dt: string;
  is_pinned: boolean;
  pin_index?: number | null;
}

export interface NoteDTO extends NoteMetaDTO {
  body: string;
}

export interface NoteCreateDTO {
  folder_id: number;
  title?: string;
  body?: string;
}

export interface NoteUpdateDTO {
  folder_id?: number;
  title?: string;
  body?: string;
  is_pinned?: boolean;
}

export interface PinnedNotesReorderDTO {
  note_ids: number[];
}

export interface NotesFolderDTO {
  id: number;
  name: string;
  parent_id: number | null;
  folder_type: 'regular' | 'root' | 'trash';
}

export interface NotesFolderCreateDTO {
  name: string;
  parent_id?: number;
}

export interface NotesFolderUpdateDTO {
  name?: string;
  parent_id?: number;
}

export interface NotesFolderResponseDTO {
  id: number;
  parent_id: number | null; // null - in case of root or trash folders
  folder_type: string;
  name: string;
  notes: NoteMetaDTO[];
  subfolders: NotesFolderResponseDTO[];
}

export interface NotesFoldersResponseSchemaDTO {
  root_folder: NotesFolderResponseDTO;
  trash_folder: NotesFolderResponseDTO;
}

export type NotesExportTypeDTO = 'markdown' | 'html' | 'pdf';
export type NotesExportTargetDTO = 'single_note' | 'folder_notes' | 'all_notes';

export interface NotesExportRequestSchema {
  export_type: NotesExportTypeDTO;
  export_target: NotesExportTargetDTO;
  export_target_id?: number | null;
}

export interface NotesImportResponseDTO {
  imported_count: number;
  error_count: number;
}

export interface NotesImportHistoryDTO extends NotesImportResponseDTO {
  id: number;
  created_dt: string;
  filename: string;
  file_count: number;
  errors: { path: string; message: string }[];
}

export interface NoteSearchResultDTO extends NoteMetaDTO {
  folders_path: string[];
  matched_in_title: boolean;
  matched_in_body: boolean;
  match_kind: 'exact' | 'prefix' | 'fuzzy';
  find_query: string | null;
}

export interface NotesAttachmentDTO {
  id: number;
  note_id: number;
  attachment_type: 'image' | 'file';
  content_type: string;
  original_filename: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  created_dt: string;
  url: string;
}
