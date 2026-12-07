"use client";

import { useMemo, useState } from "react";
import {
  DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  addDays, addMonths, differenceInCalendarDays, endOfMonth, endOfWeek, format, isSameMonth, isToday,
  parseISO, startOfMonth, startOfWeek, subMonths,
} from "date-fns";
import { es } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Task } from "@/lib/types";
import { cn, toDateKey } from "@/lib/utils";
import type { ViewProps } from "../project-view";
import { PriorityFlag } from "../ui";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** Mueve la fecha de entrega (y el inicio, si hay) conservando la duración. */
export function shiftDates(task: Task, newDue: string) {
  const patch: { due_date: string; start_date?: string } = { due_date: newDue };
  if (task.start_date && task.due_date) {
    const delta = differenceInCalendarDays(parseISO(newDue), parseISO(task.due_date));
    patch.start_date = toDateKey(addDays(parseISO(task.start_date), delta));
  } else if (task.start_date && task.start_date > newDue) {
    patch.start_date = newDue;
  }
  return patch;
}

export function CalendarView({ data, tasks, openTask }: ViewProps) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [dragging, setDragging] = useState<Task | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const statusById = useMemo(() => new Map(data.statuses.map((s) => [s.id, s])), [data.statuses]);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
    const out: Date[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
    return out;
  }, [month]);

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    tasks.forEach((t) => {
      if (!t.due_date) return;
      map.set(t.due_date, [...(map.get(t.due_date) ?? []), t]);
    });
    return map;
  }, [tasks]);

  const undated = tasks.filter((t) => !t.due_date);

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const task = tasks.find((t) => t.id === e.active.id);
    const day = e.over?.id ? String(e.over.id) : null;
    if (!task || !day || day === task.due_date) return;
    data.updateTask(task.id, shiftDates(task, day));
  }

  async function createOn(day: string) {
    const first = data.statuses[0];
    if (!first) return;
    const t = await data.createTask({ title: "Nueva tarea", status_id: first.id, due_date: day });
    if (t) openTask(t.id);
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setDragging(tasks.find((t) => t.id === e.active.id) ?? null)}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div className="flex h-full min-h-0 gap-4 p-4">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="mb-3 flex items-center gap-2">
            <button className="btn-outline p-1.5" onClick={() => setMonth(subMonths(month, 1))} aria-label="Mes anterior">
              <ChevronLeft size={16} />
            </button>
            <button className="btn-outline p-1.5" onClick={() => setMonth(addMonths(month, 1))} aria-label="Mes siguiente">
              <ChevronRight size={16} />
            </button>
            <button className="btn-outline" onClick={() => setMonth(startOfMonth(new Date()))}>
              Hoy
            </button>
            <h2 className="ml-2 text-lg font-semibold capitalize">{format(month, "MMMM yyyy", { locale: es })}</h2>
          </div>

          <div className="grid grid-cols-7 border-l border-t border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {WEEKDAYS.map((d) => (
              <div key={d} className="border-b border-r border-slate-200 bg-white px-2 py-1.5">
                {d}
              </div>
            ))}
          </div>
          <div
            className="grid min-h-0 flex-1 grid-cols-7 border-l border-slate-200"
            style={{ gridTemplateRows: `repeat(${days.length / 7}, minmax(0, 1fr))` }}
          >
            {days.map((day) => {
              const key = toDateKey(day);
              return (
                <DayCell
                  key={key}
                  dayKey={key}
                  date={day}
                  outside={!isSameMonth(day, month)}
                  tasks={byDay.get(key) ?? []}
                  doneIds={new Set(tasks.filter((t) => statusById.get(t.status_id)?.is_done).map((t) => t.id))}
                  colorOf={(t) => statusById.get(t.status_id)?.color ?? "#94a3b8"}
                  openTask={openTask}
                  onCreate={() => createOn(key)}
                />
              );
            })}
          </div>
        </div>

        <aside className="flex w-56 shrink-0 flex-col rounded-lg border border-slate-200 bg-white">
          <p className="border-b border-slate-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Sin fecha ({undated.length})
          </p>
          <div className="scrollbar-thin flex-1 space-y-1 overflow-y-auto p-2">
            {undated.map((t) => (
              <Chip key={t.id} task={t} color={statusById.get(t.status_id)?.color ?? "#94a3b8"} onOpen={() => openTask(t.id)} />
            ))}
            {undated.length === 0 && <p className="px-1 text-xs text-slate-400">Todas las tareas tienen fecha 🎉</p>}
            {undated.length > 0 && <p className="px-1 pt-2 text-[11px] text-slate-400">Arrastralas a un día para asignarles entrega.</p>}
          </div>
        </aside>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging && (
          <div className="w-44">
            <Chip task={dragging} color={statusById.get(dragging.status_id)?.color ?? "#94a3b8"} overlay />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function DayCell({
  dayKey, date, outside, tasks, doneIds, colorOf, openTask, onCreate,
}: {
  dayKey: string;
  date: Date;
  outside: boolean;
  tasks: Task[];
  doneIds: Set<string>;
  colorOf: (t: Task) => string;
  openTask: (id: string) => void;
  onCreate: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dayKey });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "group flex min-h-24 flex-col overflow-hidden border-b border-r border-slate-200 bg-white p-1",
        outside && "bg-slate-50/80",
        isOver && "bg-brand-50",
      )}
    >
      <div className="mb-1 flex items-center justify-between">
        <span
          className={cn(
            "flex h-6 w-6 items-center justify-center rounded-full text-xs",
            outside ? "text-slate-300" : "text-slate-600",
            isToday(date) && "bg-brand-600 font-semibold text-white",
          )}
        >
          {format(date, "d")}
        </span>
        <button
          onClick={onCreate}
          className="rounded p-0.5 text-slate-400 opacity-0 hover:bg-slate-100 group-hover:opacity-100"
          title="Nueva tarea este día"
        >
          <Plus size={13} />
        </button>
      </div>
      <div className="scrollbar-thin flex-1 space-y-1 overflow-y-auto">
        {tasks.map((t) => (
          <Chip key={t.id} task={t} color={colorOf(t)} done={doneIds.has(t.id)} onOpen={() => openTask(t.id)} />
        ))}
      </div>
    </div>
  );
}

function Chip({
  task, color, done, onOpen, overlay,
}: { task: Task; color: string; done?: boolean; onOpen?: () => void; overlay?: boolean }) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: task.id, disabled: overlay });
  return (
    <div
      ref={overlay ? undefined : setNodeRef}
      {...(overlay ? {} : attributes)}
      {...(overlay ? {} : listeners)}
      onClick={onOpen}
      className={cn(
        "flex cursor-pointer items-center gap-1 truncate rounded border-l-[3px] bg-slate-50 px-1.5 py-1 text-xs hover:bg-slate-100",
        isDragging && "opacity-30",
        overlay && "shadow-lg",
        done && "text-slate-400 line-through",
      )}
      style={{ borderLeftColor: color }}
      title={task.title}
    >
      <PriorityFlag priority={task.priority} />
      <span className="truncate">{task.title}</span>
    </div>
  );
}
