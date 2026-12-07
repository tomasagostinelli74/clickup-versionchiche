"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, MessageSquare, Paperclip, Plus } from "lucide-react";
import type { Status, Task } from "@/lib/types";
import { PRIORITIES, PRIORITY_ORDER, cn, fmtDate, isOverdue } from "@/lib/utils";
import type { ViewProps } from "../project-view";
import { AvatarStack, MenuItem, Popover, PriorityFlag, StatusDot, TagChip } from "../ui";
import { useWorkspace } from "../workspace";

type SortKey = "position" | "title" | "due_date" | "priority";

export function ListView({ data, tasks, openTask }: ViewProps) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "position", dir: 1 });
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const sorted = useMemo(() => {
    const arr = [...tasks];
    arr.sort((a, b) => {
      let r = 0;
      if (sort.key === "title") r = a.title.localeCompare(b.title);
      else if (sort.key === "priority") r = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      else if (sort.key === "due_date") r = (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");
      else r = a.position - b.position;
      return r * sort.dir;
    });
    return arr;
  }, [tasks, sort]);

  function header(key: SortKey, label: string, className?: string) {
    const active = sort.key === key;
    return (
      <button
        className={cn("flex items-center gap-1 hover:text-slate-700", active && "text-slate-700", className)}
        onClick={() => setSort(active ? { key, dir: sort.dir === 1 ? -1 : 1 } : { key, dir: 1 })}
      >
        {label}
        {active && key !== "position" && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
      </button>
    );
  }

  return (
    <div className="scrollbar-thin h-full overflow-auto p-4">
      <div className="min-w-[860px]">
        <div className="grid grid-cols-[minmax(280px,1fr)_120px_110px_110px_180px] gap-3 px-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          {header("title", "Tarea")}
          <span>Asignados</span>
          {header("due_date", "Entrega")}
          {header("priority", "Prioridad")}
          <span>Etiquetas</span>
        </div>

        {data.statuses.map((status) => {
          const rows = sorted.filter((t) => t.status_id === status.id);
          const isCollapsed = collapsed[status.id];
          return (
            <div key={status.id} className="mb-4 overflow-visible rounded-lg border border-slate-200 bg-white">
              <button
                onClick={() => setCollapsed((c) => ({ ...c, [status.id]: !c[status.id] }))}
                className="flex w-full items-center gap-2 border-b border-slate-100 px-3 py-2 text-left"
              >
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                <span
                  className="rounded px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-white"
                  style={{ background: status.color }}
                >
                  {status.name}
                </span>
                <span className="text-xs text-slate-400">{rows.length}</span>
              </button>
              {!isCollapsed && (
                <>
                  {rows.map((task) => (
                    <Row key={task.id} task={task} status={status} statuses={data.statuses} data={data} openTask={openTask} />
                  ))}
                  <InlineAdd onCreate={(title) => data.createTask({ title, status_id: status.id })} />
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Row({
  task, status, statuses, data, openTask,
}: { task: Task; status: Status; statuses: Status[]; data: ViewProps["data"]; openTask: (id: string) => void }) {
  const { profileById, tagById } = useWorkspace();
  const people = task.task_assignees.map((a) => profileById.get(a.user_id)).filter((p) => !!p);
  const tags = task.task_tags.map((t) => tagById.get(t.tag_id)).filter((t) => !!t);

  return (
    <div
      onClick={() => openTask(task.id)}
      className="grid cursor-pointer grid-cols-[minmax(280px,1fr)_120px_110px_110px_180px] items-center gap-3 border-b border-slate-100 px-3 py-2 text-sm last:border-b-0 hover:bg-slate-50"
    >
      <div className="flex min-w-0 items-center gap-2">
        <Popover trigger={() => <span className="block cursor-pointer p-0.5"><StatusDot color={status.color} /></span>}>
          {(close) =>
            statuses.map((s) => (
              <MenuItem
                key={s.id}
                active={s.id === status.id}
                onClick={() => {
                  close();
                  data.updateTask(task.id, { status_id: s.id });
                }}
              >
                <StatusDot color={s.color} /> {s.name}
              </MenuItem>
            ))
          }
        </Popover>
        <span className={cn("truncate", status.is_done && "text-slate-400 line-through")}>{task.title}</span>
        {task.subtasks.length > 0 && (
          <span className="shrink-0 text-xs text-slate-400">
            {task.subtasks.filter((s) => s.done).length}/{task.subtasks.length}
          </span>
        )}
        {task.comments.length > 0 && (
          <span className="flex shrink-0 items-center gap-0.5 text-xs text-slate-400">
            <MessageSquare size={11} /> {task.comments.length}
          </span>
        )}
        {task.attachments.length > 0 && (
          <span className="flex shrink-0 items-center gap-0.5 text-xs text-slate-400">
            <Paperclip size={11} /> {task.attachments.length}
          </span>
        )}
      </div>
      <AvatarStack profiles={people} />
      <span className={cn("text-xs", isOverdue(task.due_date, status.is_done) ? "font-medium text-red-600" : "text-slate-600")}>
        {fmtDate(task.due_date) || <span className="text-slate-300">—</span>}
      </span>
      <Popover trigger={() => <span className="block cursor-pointer"><PriorityFlag priority={task.priority} showLabel /></span>}>
        {(close) =>
          PRIORITIES.map((p) => (
            <MenuItem
              key={p.value}
              active={p.value === task.priority}
              onClick={() => {
                close();
                data.updateTask(task.id, { priority: p.value });
              }}
            >
              <PriorityFlag priority={p.value} showLabel />
            </MenuItem>
          ))
        }
      </Popover>
      <div className="flex flex-wrap gap-1">
        {tags.map((t) => (
          <TagChip key={t.id} tag={t} />
        ))}
      </div>
    </div>
  );
}

function InlineAdd({ onCreate }: { onCreate: (title: string) => Promise<unknown> }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");

  async function submit() {
    if (title.trim()) await onCreate(title.trim());
    setTitle("");
  }

  if (!adding) {
    return (
      <button
        onClick={() => setAdding(true)}
        className="flex w-full items-center gap-1 px-3 py-2 text-sm text-slate-400 hover:bg-slate-50 hover:text-slate-600"
      >
        <Plus size={14} /> Agregar tarea
      </button>
    );
  }
  return (
    <div className="px-3 py-2">
      <input
        autoFocus
        className="input py-1.5"
        placeholder="Nombre de la tarea… (Enter para guardar)"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") setAdding(false);
        }}
        onBlur={() => {
          submit();
          setAdding(false);
        }}
      />
    </div>
  );
}
