"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, differenceInCalendarDays, format, isToday, isWeekend, parseISO, startOfWeek } from "date-fns";
import { es } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Task } from "@/lib/types";
import { cn, toDateKey } from "@/lib/utils";
import type { ViewProps } from "../project-view";
import { AvatarStack } from "../ui";
import { useWorkspace } from "../workspace";

const DAYS = 56;
const LEFT = 260;

type DragState = {
  id: string;
  mode: "move" | "start" | "end";
  originX: number;
  delta: number;
};

export function TimelineView({ data, tasks, openTask }: ViewProps) {
  const { profileById } = useWorkspace();
  const [rangeStart, setRangeStart] = useState(() => startOfWeek(addDays(new Date(), -7), { weekStartsOn: 1 }));
  const [zoom, setZoom] = useState(34);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(rangeStart, i)), [rangeStart]);
  const width = DAYS * zoom;

  const groups = useMemo(
    () =>
      data.statuses.map((s) => ({
        status: s,
        tasks: tasks
          .filter((t) => t.status_id === s.id)
          .sort((a, b) => (a.start_date ?? a.due_date ?? "9999").localeCompare(b.start_date ?? b.due_date ?? "9999")),
      })),
    [data.statuses, tasks],
  );

  // Arrastre de barras con eventos de puntero a nivel ventana.
  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const next = { ...cur, delta: Math.round((e.clientX - cur.originX) / zoom) };
      dragRef.current = next;
      setDrag(next);
    };
    const onUp = () => {
      const cur = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!cur) return;
      const task = tasks.find((t) => t.id === cur.id);
      if (!task) return;
      if (cur.delta === 0) {
        if (cur.mode === "move") openTask(task.id);
        return;
      }
      const { start, end } = previewDates(task, cur);
      data.updateTask(task.id, { start_date: start, due_date: end });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [drag, zoom, tasks, data, openTask]);

  function beginDrag(e: React.PointerEvent, id: string, mode: DragState["mode"]) {
    e.preventDefault();
    e.stopPropagation();
    const s = { id, mode, originX: e.clientX, delta: 0 };
    dragRef.current = s;
    setDrag(s);
  }

  function schedule(task: Task, e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const idx = Math.floor((e.clientX - rect.left) / zoom);
    const day = toDateKey(addDays(rangeStart, idx));
    data.updateTask(task.id, { start_date: day, due_date: toDateKey(addDays(parseISO(day), 2)) });
  }

  const todayOffset = differenceInCalendarDays(new Date(), rangeStart);

  return (
    <div className="flex h-full min-h-0 flex-col p-4">
      <div className="mb-3 flex items-center gap-2">
        <button className="btn-outline p-1.5" onClick={() => setRangeStart(addDays(rangeStart, -14))} aria-label="Anterior">
          <ChevronLeft size={16} />
        </button>
        <button className="btn-outline p-1.5" onClick={() => setRangeStart(addDays(rangeStart, 14))} aria-label="Siguiente">
          <ChevronRight size={16} />
        </button>
        <button className="btn-outline" onClick={() => setRangeStart(startOfWeek(addDays(new Date(), -7), { weekStartsOn: 1 }))}>
          Hoy
        </button>
        <span className="ml-2 text-sm text-slate-500">
          {format(days[0], "d MMM", { locale: es })} – {format(days[DAYS - 1], "d MMM yyyy", { locale: es })}
        </span>
        <div className="ml-auto flex items-center gap-1 text-xs text-slate-500">
          Zoom
          {[22, 34, 50].map((z, i) => (
            <button
              key={z}
              onClick={() => setZoom(z)}
              className={cn("rounded px-2 py-1", zoom === z ? "bg-brand-100 text-brand-700" : "hover:bg-slate-100")}
            >
              {["S", "M", "L"][i]}
            </button>
          ))}
        </div>
      </div>

      <div ref={scroller} className="scrollbar-thin min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <div style={{ width: LEFT + width }} className="relative">
          {/* Encabezado de días */}
          <div className="sticky top-0 z-20 flex border-b border-slate-200 bg-white">
            <div className="sticky left-0 z-30 shrink-0 border-r border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400" style={{ width: LEFT }}>
              Tarea
            </div>
            {days.map((d) => (
              <div
                key={d.toISOString()}
                className={cn(
                  "shrink-0 border-r border-slate-100 py-1 text-center text-[10px] leading-tight text-slate-400",
                  isWeekend(d) && "bg-slate-50",
                  isToday(d) && "font-bold text-brand-600",
                )}
                style={{ width: zoom }}
              >
                {(d.getDate() === 1 || d.getTime() === days[0].getTime()) && (
                  <div className="font-semibold capitalize text-slate-600">{format(d, "MMM", { locale: es })}</div>
                )}
                {d.getDate() !== 1 && d.getTime() !== days[0].getTime() && <div>&nbsp;</div>}
                <div>{format(d, "d")}</div>
              </div>
            ))}
          </div>

          {groups.map(({ status, tasks: rows }) => (
            <div key={status.id}>
              <div className="sticky left-0 flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-1.5" style={{ width: LEFT + width }}>
                <span className="rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white" style={{ background: status.color }}>
                  {status.name}
                </span>
                <span className="text-xs text-slate-400">{rows.length}</span>
              </div>
              {rows.map((task) => {
                const people = task.task_assignees.map((a) => profileById.get(a.user_id)).filter((p) => !!p);
                const isDragging = drag?.id === task.id;
                const { start, end } = isDragging && drag ? previewDates(task, drag) : { start: task.start_date ?? task.due_date, end: task.due_date };
                const hasDates = !!end;
                const left = start ? differenceInCalendarDays(parseISO(start), rangeStart) * zoom : 0;
                const barW = start && end ? (differenceInCalendarDays(parseISO(end), parseISO(start)) + 1) * zoom : 0;

                return (
                  <div key={task.id} className="group flex h-10 border-b border-slate-100 hover:bg-slate-50/60">
                    <button
                      onClick={() => openTask(task.id)}
                      className="sticky left-0 z-10 flex shrink-0 items-center gap-2 truncate border-r border-slate-200 bg-white px-3 text-left text-sm group-hover:bg-slate-50"
                      style={{ width: LEFT }}
                    >
                      <span className={cn("truncate", status.is_done && "text-slate-400 line-through")}>{task.title}</span>
                      <span className="ml-auto shrink-0">
                        <AvatarStack profiles={people} size={18} max={2} />
                      </span>
                    </button>
                    <div
                      className={cn("relative shrink-0", !hasDates && "cursor-copy")}
                      style={{
                        width,
                        backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent ${zoom - 1}px, #f1f5f9 ${zoom - 1}px, #f1f5f9 ${zoom}px)`,
                      }}
                      onClick={!hasDates ? (e) => schedule(task, e) : undefined}
                      title={!hasDates ? "Click para programar esta tarea" : undefined}
                    >
                      {!hasDates && (
                        <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-300 opacity-0 group-hover:opacity-100">
                          Sin fechas · click en un día para programar
                        </span>
                      )}
                      {hasDates && (
                        <div
                          onPointerDown={(e) => beginDrag(e, task.id, "move")}
                          className={cn(
                            "absolute top-1.5 flex h-7 cursor-grab items-center rounded-md px-2 text-xs font-medium text-white shadow-sm",
                            isDragging && "cursor-grabbing ring-2 ring-brand-300",
                          )}
                          style={{ left, width: Math.max(barW, zoom), background: status.color }}
                          title={`${task.title}${start ? ` · ${start} → ${end}` : ""}`}
                        >
                          <span
                            onPointerDown={(e) => beginDrag(e, task.id, "start")}
                            className="absolute inset-y-0 left-0 w-2 cursor-ew-resize rounded-l-md hover:bg-black/20"
                          />
                          <span className="truncate">{task.title}</span>
                          <span
                            onPointerDown={(e) => beginDrag(e, task.id, "end")}
                            className="absolute inset-y-0 right-0 w-2 cursor-ew-resize rounded-r-md hover:bg-black/20"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

          {todayOffset >= 0 && todayOffset < DAYS && (
            <div
              className="pointer-events-none absolute bottom-0 top-0 z-10 w-0.5 bg-brand-500/60"
              style={{ left: LEFT + todayOffset * zoom + zoom / 2 }}
            />
          )}
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-400">
        Arrastrá una barra para moverla, o sus bordes para cambiar inicio y entrega.
      </p>
    </div>
  );
}

function previewDates(task: Task, drag: DragState) {
  const due = task.due_date!;
  const start = task.start_date ?? due;
  const shift = (d: string, n: number) => toDateKey(addDays(parseISO(d), n));
  let s = start;
  let e = due;
  if (drag.mode === "move") {
    s = shift(start, drag.delta);
    e = shift(due, drag.delta);
  } else if (drag.mode === "start") {
    s = shift(start, drag.delta);
    if (s > e) s = e;
  } else {
    e = shift(due, drag.delta);
    if (e < s) e = s;
  }
  return { start: s, end: e };
}
