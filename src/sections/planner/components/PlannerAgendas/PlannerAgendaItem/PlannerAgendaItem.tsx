import { useState } from 'react';
import * as React from 'react';

import type {
  PlannerItemStateDTO,
  PlannerItemContentDTO,
  PlannerAgendaItemUpdateDTO,
  PlannerAgendaItemDTO,
  PlannerAgendaDTO,
} from '@api/planner';
import { Dropdown, DropdownItem, DropdownSubmenu } from '@common/components/Dropdown';
import { Icon } from '@common/components/Icon';
import { getNextDay, formatDateForDisplay } from '@common/utils/date_utils';
import { PlannerItemText } from '@planner/components/PlannerItemText/PlannerItemText';

interface AgendaItemProps {
  item: PlannerAgendaItemDTO;
  onDragStartItem?: () => void;
  onDragEndItem?: () => void;
  onUpdateItem: (itemId: number, changes: PlannerAgendaItemUpdateDTO) => void;
  onDeleteItem?: (itemId: number) => void;
  onCopyItem?: (itemId: number, toAgendaId: number) => void;
  onMoveItem?: (itemId: number, fromAgendaId: number, toAgendaId: number) => void;
  onCopyToDay?: (date: Date, itemContent: PlannerItemContentDTO) => void;
  selectedDate?: Date;
  copyAgendasMap?: {
    currentMonth: PlannerAgendaDTO;
    nextMonth: PlannerAgendaDTO;
    customAgendas: PlannerAgendaDTO[];
  };
}

const PlannerAgendaItem = ({
  item,
  onDragStartItem,
  onDragEndItem,
  onUpdateItem,
  onDeleteItem,
  onCopyItem,
  onMoveItem,
  onCopyToDay,
  selectedDate,
  copyAgendasMap,
}: AgendaItemProps) => {
  const isEmptyItem: boolean = item.id === -1;

  const [isEditing, setIsEditing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const onToggleCheckbox = () => {
    let newState: PlannerItemStateDTO;

    if (item.state === 'todo') {
      newState = 'completed';
    } else {
      newState = 'todo';
    }

    onUpdateItem(item.id, { state: newState });
  };

  const onDropActionClick = () => {
    onUpdateItem(item.id, { state: 'dropped' });
  };

  const onDeleteActionClick = () => {
    onDeleteItem?.(item.id);
  };

  const handleCopyToAgenda = (toAgendaId: number | undefined) => {
    if (!toAgendaId) {
      return;
    }
    onCopyItem?.(item.id, toAgendaId);
  };

  const handleMoveToAgenda = (toAgendaId: number | undefined) => {
    if (!toAgendaId) {
      return;
    }
    onMoveItem?.(item.id, item.agenda_id, toAgendaId);
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    e.dataTransfer.setData('text/plain', JSON.stringify(item));
    e.dataTransfer.effectAllowed = 'move';
    setIsDragging(true);
    onDragStartItem?.();
  };

  const handleDragEnd = (e: React.DragEvent) => {
    setIsDragging(false);
    if (e.target instanceof HTMLElement) {
      e.target.style.opacity = '1';
    }
    onDragEndItem?.();
  };

  const canDrag = !isEmptyItem && !isEditing;
  const showCheckbox: boolean = !isEmptyItem;
  const showExtraActions: boolean = !isEmptyItem;

  const copyDates: Array<{ date: Date; label: string; key: string }> = [];
  if (selectedDate) {
    const today = new Date();
    const tomorrow = getNextDay(today);
    copyDates.push({
      date: today,
      label: formatDateForDisplay(today, true),
      key: 'today',
    });
    copyDates.push({
      date: tomorrow,
      label: formatDateForDisplay(tomorrow, true),
      key: 'tomorrow',
    });

    if (![today.toDateString(), tomorrow.toDateString()].includes(selectedDate.toDateString())) {
      copyDates.push({
        date: selectedDate,
        label: formatDateForDisplay(selectedDate, true),
        key: 'selected_date',
      });
    }

    const nextDate = getNextDay(selectedDate);
    if (![today.toDateString(), tomorrow.toDateString()].includes(nextDate.toDateString())) {
      copyDates.push({
        date: nextDate,
        label: formatDateForDisplay(nextDate, true),
        key: 'next_date',
      });
    }

    copyDates.sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  const copyCustomAgendas = copyAgendasMap?.customAgendas.filter(
    (agenda) => agenda.id !== item.agenda_id,
  );

  return (
    <div
      className={`group flex items-center gap-2 min-h-10 p-2
                     ${isDragging ? 'opacity-50' : 'opacity-100'}
                     transition-opacity duration-200 hover:bg-bg-hover rounded`}
      draggable={canDrag}
      onDragStart={canDrag ? handleDragStart : undefined}
      onDragEnd={canDrag ? handleDragEnd : undefined}
    >
      {showCheckbox && (
        <div
          onClick={onToggleCheckbox}
          className={`flex-none w-5 h-5 rounded flex items-center justify-center cursor-pointer
                         ${
                           item.state === 'todo'
                             ? 'bg-bg-main border border-border-main'
                             : item.state === 'completed'
                               ? 'bg-bg-green border border-border-green'
                               : 'bg-bg-blue border border-border-blue'
                         }`}
          aria-checked={item.state === 'completed'}
          aria-label={item.state[0].toUpperCase() + item.state.slice(1)}
          title={item.state[0].toUpperCase() + item.state.slice(1)}
          role="checkbox"
        >
          {item.state === 'completed' && (
            <Icon name="checkboxCompleted" size={48} className="h-3 w-3 text-white" />
          )}
          {item.state === 'dropped' && (
            <Icon name="checkboxDropped" size={48} className="h-3 w-3 text-white" />
          )}
        </div>
      )}

      <PlannerItemText
        item={item}
        isEditing={isEditing}
        setIsEditing={setIsEditing}
        onSave={(itemContent) => {
          onUpdateItem(item.id, itemContent);
        }}
      />

      {showExtraActions && (
        <div className="flex-none relative opacity-100 md:opacity-0 md:group-hover:opacity-100 text-text-main p-1 bg-transparent transition-opacity">
          <Dropdown
            buttonIcon={<Icon name="dots" size={48} className="h-6 w-6" />}
            buttonTitle="Extra actions"
            className="ml-2"
            dropdownClassName="w-64"
          >
            <>
              <DropdownSubmenu
                label={
                  <>
                    <Icon name="copy" size={48} className="h-4 w-4 mr-2" /> Copy
                  </>
                }
              >
                <div className="border-t border-gray-200" />
                <div>
                  {copyDates.map((copyDate) => (
                    <DropdownItem
                      key={copyDate.key}
                      onClick={() => {
                        onCopyToDay?.(copyDate.date, {
                          text: item.text,
                          note_links: item.note_links,
                        });
                      }}
                    >
                      {copyDate.label}
                    </DropdownItem>
                  ))}
                </div>
                <div className="border-t border-gray-200" />
                <div>
                  {copyAgendasMap?.currentMonth.id !== item.agenda_id && (
                    <DropdownItem
                      onClick={() => handleCopyToAgenda(copyAgendasMap?.currentMonth.id)}
                    >
                      Current month ({copyAgendasMap?.currentMonth.name})
                    </DropdownItem>
                  )}
                  {copyAgendasMap?.nextMonth.id !== item.agenda_id && (
                    <DropdownItem onClick={() => handleCopyToAgenda(copyAgendasMap?.nextMonth.id)}>
                      Next month ({copyAgendasMap?.nextMonth.name})
                    </DropdownItem>
                  )}
                </div>
                {copyCustomAgendas && copyCustomAgendas.length > 0 && (
                  <div>
                    {copyCustomAgendas.map((customAgenda) => (
                      <DropdownItem
                        key={customAgenda.id}
                        onClick={() => handleCopyToAgenda(customAgenda.id)}
                      >
                        {customAgenda.name}
                      </DropdownItem>
                    ))}
                  </div>
                )}
                <div className="border-t border-gray-200" />
              </DropdownSubmenu>
            </>

            <>
              <DropdownSubmenu
                label={
                  <>
                    <Icon name="move" size={48} className="h-4 w-4 mr-2" /> Move
                  </>
                }
              >
                <div className="border-t border-gray-200" />
                <div>
                  {copyAgendasMap?.currentMonth.id !== item.agenda_id && (
                    <DropdownItem
                      onClick={() => handleMoveToAgenda(copyAgendasMap?.currentMonth.id)}
                    >
                      Current month ({copyAgendasMap?.currentMonth.name})
                    </DropdownItem>
                  )}
                  {copyAgendasMap?.nextMonth.id !== item.agenda_id && (
                    <DropdownItem onClick={() => handleMoveToAgenda(copyAgendasMap?.nextMonth.id)}>
                      Next month ({copyAgendasMap?.nextMonth.name})
                    </DropdownItem>
                  )}
                </div>
                {copyCustomAgendas && copyCustomAgendas?.length > 0 && (
                  <div>
                    {copyCustomAgendas.map((customAgenda) => (
                      <DropdownItem
                        key={customAgenda.id}
                        onClick={() => handleMoveToAgenda(customAgenda.id)}
                      >
                        {customAgenda.name}
                      </DropdownItem>
                    ))}
                  </div>
                )}
                <div className="border-t border-gray-200" />
              </DropdownSubmenu>
            </>

            <DropdownItem onClick={onDropActionClick} className="py-3">
              <Icon name="drop" size={48} className="h-4 w-4 mr-2" /> Drop
            </DropdownItem>
            <DropdownItem onClick={onDeleteActionClick} className="py-3">
              <Icon name="trash" size={48} className="h-4 w-4 mr-2" /> Delete
            </DropdownItem>
          </Dropdown>
        </div>
      )}
    </div>
  );
};

export default PlannerAgendaItem;
