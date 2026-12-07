"use client";

import { useMemo, useState } from "react";
import {
  DndContext, DragOverlay, PointerSensor, pointerWithin, rectIntersection, useDraggable, useDroppable,
  useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { Plus } from "lucide-react";
import type { Status, Task } from "@/lib/types";
import { cn, positionBetween } from "@/lib/utils";
import type { ViewProps } from "../project-view";
import { TaskCard } from "../task-card";

// Priorizamos soltar sobre una tarjeta (para insertar antes de ella); si no, la columna.
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const cards = hits.filter((h) => String(h.id).startsWith("card:"));
  if (cards.length) return cards;
  return hits.length ? hits : rectIntersection(args);
};

export function KanbanView({ data, tasks, openTask }: ViewProps) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [dragging, setDragging] = useState<Task | null>(null);

  const byStatus = useMemo(() => {
    const map = new Map<string, Task[]>();
    data.statuses.forEach((s) => map.set(s.id, []));
    [...tasks].sort((a, b) => a.position - b.position).forEach((t) => map.get(t.status_id)?.push(t));
    return map;
  }, [tasks, data.statuses]);

  function onDragStart(e: DragStartEvent) {
    setDragging(tasks.find((t) => t.id === e.active.id) ?? null);
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const task = tasks.find((t) => t.id === e.active.id);
    const overId = e.over?.id ? String(e.over.id) : null;
    if (!task || !overId) return;

    let statusId: string;
    let position: number;

    if (overId.startsWith("card:")) {
      const target = tasks.find((t) => t.id === overId.slice(5));
      if (!target || target.id === task.id) return;
      statusId = target.status_id;
      const col = (byStatus.get(statusId) ?? []).filter((t) => t.id !== task.id);
      const idx = col.findIndex((t) => t.id === target.id);
      position = positionBetween(col[idx - 1]?.position, target.position);
    } else {
      statusId = overId.slice(4);
      const col = (byStatus.get(statusId) ?? []).filter((t) => t.id !== task.id);
      position = positionBetween(col[col.length - 1]?.position, null);
    }

    if (statusId === task.status_id && position === task.position) return;
    data.updateTask(task.id, { status_id: statusId, position });
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div className="scrollbar-thin flex h-full gap-3 overflow-x-auto p-4">
        {data.statuses.map((status) => (
          <Column
            key={status.id}
            status={status}
            tasks={byStatus.get(status.id) ?? []}
            openTask={openTask}
            onCreate={(title) => data.createTask({ title, status_id: status.id })}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging && (
          <div className="w-72 rotate-2 cursor-grabbing">
            <TaskCard task={dragging} className="shadow-xl" />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function Column({
  status,
  tasks,
  openTask,
  onCreate,
}: {
  status: Status;
  tasks: Task[];
  openTask: (id: string) => void;
  onCreate: (title: string) => Promise<unknown>;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${status.id}` });
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");

  async function submit() {
    if (!title.trim()) {
      setAdding(false);
      return;
    }
    await onCreate(title.trim());
    setTitle("");
  }

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex h-full w-72 shrink-0 flex-col rounded-xl bg-slate-100/70 transition",
        isOver && "bg-brand-50 ring-2 ring-brand-200",
      )}
    >
      <div className="flex items-center gap-2 px-3 pb-2 pt-3">
        <span
          className="flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-white"
          style={{ background: status.color }}
        >
          {status.name}
        </span>
        <span className="text-xs text-slate-400">{tasks.length}</span>
        <button
          className="ml-auto rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          onClick={() => setAdding(true)}
          title="Agregar tarea"
        >
          <Plus size={15} />
        </button>
      </div>

      <div className="scrollbar-thin flex-1 space-y-2 overflow-y-auto px-2 pb-2">
        {tasks.map((task) => (
          <DraggableCard key={task.id} task={task} done={status.is_done} onOpen={() => openTask(task.id)} />
        ))}

        {adding ? (
          <div className="rounded-lg border border-brand-200 bg-white p-2 shadow-sm">
            <input
              autoFocus
              className="w-full text-sm outline-none"
              placeholder="Nombre de la tarea…"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit();
                if (e.key === "Escape") {
                  setAdding(false);
                  setTitle("");
                }
              }}
              onBlur={submit}
            />
          </div>
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-sm text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
          >
            <Plus size={14} /> Agregar tarea
          </button>
        )}
      </div>
    </div>
  );
}

function DraggableCard({ task, done, onOpen }: { task: Task; done: boolean; onOpen: () => void }) {
  const drag = useDraggable({ id: task.id });
  const drop = useDroppable({ id: `card:${task.id}` });

  return (
    <div
      ref={(el) => {
        drag.setNodeRef(el);
        drop.setNodeRef(el);
      }}
      {...drag.attributes}
      {...drag.listeners}
      onClick={onOpen}
      className={cn(
        "relative cursor-pointer",
        drag.isDragging && "opacity-30",
        drop.isOver && !drag.isDragging &&
          "before:absolute before:-top-1.5 before:left-1 before:right-1 before:h-0.5 before:rounded before:bg-brand-500",
      )}
    >
      <TaskCard task={task} done={done} />
    </div>
  );
}
