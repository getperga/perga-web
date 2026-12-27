export type PlannerItemStateDTO = 'todo' | 'completed' | 'snoozed' | 'dropped';

export interface PlannerNoteLinkDTO {
  note_id: number;
  offset: number;
}

export interface PlannerItemContentDTO {
  text: string;
  note_links?: PlannerNoteLinkDTO[];
}

export interface BasePlannerItemDTO extends PlannerItemContentDTO {
  id: number;
  state: PlannerItemStateDTO;
  index: number;
}

export interface PlannerDayItemDTO extends BasePlannerItemDTO {
  day: string;
  reminder_time?: string | null;
  is_reminder_sent?: boolean;
}

export interface PlannerDayItemCreateDTO extends PlannerItemContentDTO {
  day: string;
}

export interface PlannerDayItemUpdateDTO extends Partial<PlannerItemContentDTO> {
  day?: string;
  index?: number;
  state?: PlannerItemStateDTO;
  reminder_time?: string | null;
}

export type PlannerAgendaTypeDTO = 'monthly' | 'custom' | 'archived';

export interface PlannerAgendaDTO {
  id: number;
  name: string;
  agenda_type: PlannerAgendaTypeDTO;
  index: number;
  todo_items_cnt: number;
  completed_items_cnt: number;
}

export interface PlannerAgendaCreateDTO {
  name: string;
  agenda_type: PlannerAgendaTypeDTO;
  index?: number;
}

export interface PlannerAgendaUpdateDTO {
  name?: string;
  index?: number;
  agenda_type?: PlannerAgendaTypeDTO;
}

export interface PlannerAgendaItemDTO extends BasePlannerItemDTO {
  agenda_id: number;
}

export interface PlannerAgendasWithItemsDTO {
  agendas: PlannerAgendaDTO[];
  items: Record<number, PlannerAgendaItemDTO[]>;
}

export interface PlannerAgendaItemCreateDTO extends PlannerItemContentDTO {
  agenda_id: number;
}

export interface PlannerAgendaItemUpdateDTO extends Partial<PlannerItemContentDTO> {
  agenda_id?: number;
  index?: number;
  state?: PlannerItemStateDTO;
}

export type PlannerAgendaActionDTO = 'delete_finished_items' | 'sort_items_by_state';
