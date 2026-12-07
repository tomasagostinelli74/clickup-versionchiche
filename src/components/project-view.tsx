"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays, Columns3, GanttChart, List, Loader2, Plus, Search, Settings2, SlidersHorizontal, X,
} from "lucide-react";
import type { Priority, Task } from "@/lib/types";
import { PRIORITIES, cn } from "@/lib/utils";
import { useProjectData } from "./project-data";
import { useWorkspace } from "./workspace";
import { Avatar, MenuItem, Popover, StatusDot, TagChip } from "./ui";
import { KanbanView } from "./views/kanban";
import { ListView } from "./views/list";
import { CalendarView } from "./views/calendar";
import { TimelineView } from "./views/timeline";
import { TaskDrawer } from "./task-drawer";
import { StatusesModal } from "./statuses-modal";

const VIEWS = [
  { id: "kanban", label: "Kanban", icon: Columns3 },
  { id: "list", label: "Lista", icon: List },
  { id: "calendar", label: "Calendario", icon: CalendarDays },
  { id: "timeline", label: "Timeline", icon: GanttChart },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

export interface ViewProps {
  data: ReturnType<typeof useProjectData>;
  tasks: Task[];
  openTask: (id: string) => void;
}

export function ProjectView({ projectId }: { projectId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { projects, spaces, members, tags, me } = useWorkspace();
  const data = useProjectData(projectId);

  const view = (VIEWS.some((v) => v.id === params.get("view")) ? params.get("view") : "kanban") as ViewId;
  const taskId = params.get("task");

  const [search, setSearch] = useState("");
  const [assignees, setAssignees] = useState<string[]>([]);
  const [priorities, setPriorities] = useState<Priority[]>([]);
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [statusesOpen, setStatusesOpen] = useState(false);

  const project = projects.find((p) => p.id === projectId);
  const space = spaces.find((s) => s.id === project?.space_id);

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.tasks.filter((t) => {
      if (q && !t.title.toLowerCase().includes(q) && !(t.description ?? "").toLowerCase().includes(q)) return false;
      if (assignees.length && !t.task_assignees.some((a) => assignees.includes(a.user_id))) return false;
      if (priorities.length && !priorities.includes(t.priority)) return false;
      if (tagFilter.length && !t.task_tags.some((tt) => tagFilter.includes(tt.tag_id))) return false;
      return true;
    });
  }, [data.tasks, search, assignees, priorities, tagFilter]);

  const activeFilters = assignees.length + priorities.length + tagFilter.length;
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function quickCreate() {
    const first = data.statuses[0];
    if (!first) return;
    const task = await data.createTask({ title: "Nueva tarea", status_id: first.id });
    if (task) setParam("task", task.id);
  }

  const viewProps: ViewProps = { data, tasks: filtered, openTask: (id) => setParam("task", id) };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="border-b border-slate-200 px-6 pt-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-400">{space?.name}</p>
            <h1 className="flex items-center gap-2 truncate text-xl font-semibold">
              <StatusDot color={project?.color ?? "#7c3aed"} size={12} />
              {project?.name ?? "Proyecto"}
            </h1>
            {project?.description && <p className="mt-0.5 truncate text-sm text-slate-500">{project.description}</p>}
          </div>
          <button className="btn-primary shrink-0" onClick={quickCreate} disabled={!data.statuses.length}>
            <Plus size={16} /> Nueva tarea
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <nav className="flex gap-1">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                onClick={() => setParam("view", v.id === "kanban" ? null : v.id)}
                className={cn(
                  "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium",
                  view === v.id
                    ? "border-brand-600 text-brand-700"
                    : "border-transparent text-slate-500 hover:text-slate-800",
                )}
              >
                <v.icon size={15} /> {v.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 pb-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="input w-48 py-1.5 pl-8"
                placeholder="Buscar tareas…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <button
              className={cn("btn-outline", assignees.length === 1 && assignees[0] === me.id && "border-brand-500 text-brand-700")}
              onClick={() => setAssignees(assignees.length === 1 && assignees[0] === me.id ? [] : [me.id])}
            >
              Mis tareas
            </button>

            <Popover
              align="right"
              className="w-64"
              trigger={() => (
                <span className={cn("btn-outline", activeFilters > 0 && "border-brand-500 text-brand-700")}>
                  <SlidersHorizontal size={14} /> Filtros{activeFilters > 0 && ` (${activeFilters})`}
                </span>
              )}
            >
              {() => (
                <div className="space-y-3 p-2">
                  <FilterGroup title="Asignado a">
                    {members.map((m) => (
                      <FilterCheck key={m.id} checked={assignees.includes(m.id)} onChange={() => setAssignees(toggle(assignees, m.id))}>
                        <Avatar profile={m} size={18} /> {m.full_name || m.email}
                      </FilterCheck>
                    ))}
                  </FilterGroup>
                  <FilterGroup title="Prioridad">
                    {PRIORITIES.map((p) => (
                      <FilterCheck key={p.value} checked={priorities.includes(p.value)} onChange={() => setPriorities(toggle(priorities, p.value))}>
                        <StatusDot color={p.color} /> {p.label}
                      </FilterCheck>
                    ))}
                  </FilterGroup>
                  <FilterGroup title="Etiquetas">
                    {tags.map((t) => (
                      <FilterCheck key={t.id} checked={tagFilter.includes(t.id)} onChange={() => setTagFilter(toggle(tagFilter, t.id))}>
                        <TagChip tag={t} />
                      </FilterCheck>
                    ))}
                  </FilterGroup>
                  {activeFilters > 0 && (
                    <button
                      className="btn-ghost w-full text-xs"
                      onClick={() => {
                        setAssignees([]);
                        setPriorities([]);
                        setTagFilter([]);
                      }}
                    >
                      <X size={12} /> Limpiar filtros
                    </button>
                  )}
                </div>
              )}
            </Popover>

            <Popover
              align="right"
              trigger={() => (
                <span className="btn-ghost p-1.5" title="Configurar">
                  <Settings2 size={16} />
                </span>
              )}
            >
              {(close) => (
                <MenuItem
                  onClick={() => {
                    close();
                    setStatusesOpen(true);
                  }}
                >
                  Editar estados
                </MenuItem>
              )}
            </Popover>
          </div>
        </div>
      </header>

      <section className="min-h-0 flex-1 overflow-hidden bg-slate-50/50">
        {data.loading ? (
          <div className="flex h-full items-center justify-center text-slate-400">
            <Loader2 className="animate-spin" />
          </div>
        ) : data.error ? (
          <p className="p-6 text-sm text-red-600">Error cargando el proyecto: {data.error}</p>
        ) : view === "kanban" ? (
          <KanbanView {...viewProps} />
        ) : view === "list" ? (
          <ListView {...viewProps} />
        ) : view === "calendar" ? (
          <CalendarView {...viewProps} />
        ) : (
          <TimelineView {...viewProps} />
        )}
      </section>

      {taskId && (
        <TaskDrawer
          key={taskId}
          taskId={taskId}
          statuses={data.statuses}
          onClose={() => setParam("task", null)}
          onChanged={data.reload}
        />
      )}

      <StatusesModal
        open={statusesOpen}
        onClose={() => setStatusesOpen(false)}
        projectId={projectId}
        statuses={data.statuses}
        tasks={data.tasks}
        onChanged={data.reload}
      />
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      <div className="max-h-40 space-y-0.5 overflow-y-auto">{children}</div>
    </div>
  );
}

function FilterCheck({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-slate-50">
      <input type="checkbox" className="accent-brand-600" checked={checked} onChange={onChange} />
      {children}
    </label>
  );
}
