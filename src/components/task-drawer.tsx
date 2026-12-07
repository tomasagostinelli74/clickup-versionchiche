"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDistanceToNow, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import {
  CalendarDays, Check, ExternalLink, Frame as Figma, FileIcon, Flag, Link2, Loader2, Paperclip, Plus, Send, Tag as TagIcon,
  Trash2, Upload, Users, X, CircleDot,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Activity, Attachment, Comment, Status, Subtask, Task } from "@/lib/types";
import { TASK_SELECT } from "@/lib/types";
import { COLORS, PRIORITIES, cn, figmaEmbedUrl, formatBytes, isFigmaUrl, positionBetween } from "@/lib/utils";
import { Avatar, MenuItem, Popover, PriorityFlag, StatusDot, TagChip } from "./ui";
import { useWorkspace } from "./workspace";

export function TaskDrawer({
  taskId, statuses, onClose, onChanged,
}: { taskId: string; statuses: Status[]; onClose: () => void; onChanged: () => void }) {
  const supabase = createClient();
  const { me } = useWorkspace();
  const [task, setTask] = useState<Task | null>(null);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    const [t, s, c, a, act] = await Promise.all([
      supabase.from("tasks").select(TASK_SELECT).eq("id", taskId).maybeSingle(),
      supabase.from("subtasks").select("*").eq("task_id", taskId).order("position"),
      supabase.from("comments").select("*").eq("task_id", taskId).order("created_at"),
      supabase.from("attachments").select("*").eq("task_id", taskId).order("created_at"),
      supabase.from("activity").select("*").eq("task_id", taskId).order("created_at"),
    ]);
    if (!t.data) setMissing(true);
    setTask(t.data as Task | null);
    setSubtasks(s.data ?? []);
    setComments(c.data ?? []);
    setAttachments(a.data ?? []);
    setActivity(act.data ?? []);
  }, [supabase, taskId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const reload = () => load();
    const ch = supabase
      .channel(`task-${taskId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments", filter: `task_id=eq.${taskId}` }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "subtasks", filter: `task_id=eq.${taskId}` }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "attachments", filter: `task_id=eq.${taskId}` }, reload)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity", filter: `task_id=eq.${taskId}` }, reload)
      .subscribe();
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "Escape" && !["INPUT", "TEXTAREA"].includes(el.tagName)) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      supabase.removeChannel(ch);
      document.removeEventListener("keydown", onKey);
    };
  }, [supabase, taskId, load, onClose]);

  async function patch(p: Partial<Task>) {
    if (!task) return;
    setTask({ ...task, ...p });
    const { error } = await supabase.from("tasks").update(p).eq("id", task.id);
    if (error) alert(`No se pudo guardar: ${error.message}`);
    await load();
    onChanged();
  }

  async function run(promise: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await promise;
    if (error) alert(error.message);
    await load();
    onChanged();
  }

  async function removeTask() {
    if (!task || !confirm("¿Borrar esta tarea?")) return;
    const paths = attachments.filter((a) => a.storage_path).map((a) => a.storage_path!);
    if (paths.length) await supabase.storage.from("attachments").remove(paths);
    await supabase.from("tasks").delete().eq("id", task.id);
    onChanged();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/20" onMouseDown={onClose}>
      <div
        className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {!task ? (
          <div className="flex flex-1 items-center justify-center text-slate-400">
            {missing ? (
              <div className="text-center">
                <p>Esta tarea ya no existe.</p>
                <button className="btn-outline mt-3" onClick={onClose}>Cerrar</button>
              </div>
            ) : (
              <Loader2 className="animate-spin" />
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3">
              <StatusPicker statuses={statuses} value={task.status_id} onChange={(status_id) => patch({ status_id })} />
              <span className="ml-auto text-xs text-slate-400">
                Creada {formatDistanceToNow(parseISO(task.created_at), { locale: es, addSuffix: true })}
              </span>
              <button className="btn-ghost p-1.5 text-red-500 hover:bg-red-50" onClick={removeTask} title="Borrar tarea">
                <Trash2 size={16} />
              </button>
              <button className="btn-ghost p-1.5" onClick={onClose} title="Cerrar">
                <X size={18} />
              </button>
            </div>

            <div className="scrollbar-thin flex-1 overflow-y-auto">
              <div className="space-y-6 px-6 py-5">
                <TitleInput value={task.title} onSave={(title) => title !== task.title && patch({ title })} />

                <Properties task={task} onPatch={patch} onRun={run} />

                <Description value={task.description ?? ""} onSave={(d) => d !== (task.description ?? "") && patch({ description: d || null })} />

                <Subtasks taskId={task.id} items={subtasks} onRun={run} />

                <Attachments taskId={task.id} items={attachments} onRun={run} />
              </div>

              <Feed taskId={task.id} comments={comments} activity={activity} meId={me.id} onRun={run} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------- */

function StatusPicker({ statuses, value, onChange }: { statuses: Status[]; value: string; onChange: (id: string) => void }) {
  const current = statuses.find((s) => s.id === value);
  return (
    <Popover
      trigger={() => (
        <span
          className="flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-white"
          style={{ background: current?.color ?? "#94a3b8" }}
        >
          {current?.name ?? "Estado"}
        </span>
      )}
    >
      {(close) =>
        statuses.map((s) => (
          <MenuItem
            key={s.id}
            active={s.id === value}
            onClick={() => {
              close();
              onChange(s.id);
            }}
          >
            <StatusDot color={s.color} /> {s.name}
          </MenuItem>
        ))
      }
    </Popover>
  );
}

function TitleInput({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <textarea
      rows={1}
      className="w-full resize-none text-2xl font-semibold outline-none [field-sizing:content]"
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() ? onSave(v.trim()) : setV(value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          (e.target as HTMLTextAreaElement).blur();
        }
      }}
    />
  );
}

function Properties({
  task, onPatch, onRun,
}: {
  task: Task;
  onPatch: (p: Partial<Task>) => void;
  onRun: (p: PromiseLike<{ error: { message: string } | null }>) => Promise<void>;
}) {
  const supabase = createClient();
  const { members, profileById, tags, tagById, reload } = useWorkspace();
  const assigned = task.task_assignees.map((a) => a.user_id);
  const taskTags = task.task_tags.map((t) => t.tag_id);
  const [newTag, setNewTag] = useState("");

  async function toggleAssignee(userId: string) {
    if (assigned.includes(userId)) {
      await onRun(supabase.from("task_assignees").delete().eq("task_id", task.id).eq("user_id", userId));
    } else {
      await onRun(supabase.from("task_assignees").insert({ task_id: task.id, user_id: userId }));
    }
  }

  async function toggleTag(tagId: string) {
    if (taskTags.includes(tagId)) {
      await onRun(supabase.from("task_tags").delete().eq("task_id", task.id).eq("tag_id", tagId));
    } else {
      await onRun(supabase.from("task_tags").insert({ task_id: task.id, tag_id: tagId }));
    }
  }

  async function createTag() {
    const name = newTag.trim();
    if (!name) return;
    const { data, error } = await supabase
      .from("tags")
      .insert({ name, color: COLORS[Math.floor(Math.random() * COLORS.length)] })
      .select("id")
      .single();
    if (error) return alert(error.message);
    setNewTag("");
    await reload();
    await onRun(supabase.from("task_tags").insert({ task_id: task.id, tag_id: data.id }));
  }

  return (
    <div className="grid grid-cols-[130px_1fr] items-center gap-x-4 gap-y-3 text-sm">
      <Label icon={<Users size={14} />}>Asignados</Label>
      <Popover
        className="w-64"
        trigger={() => (
          <div className="flex min-h-8 cursor-pointer flex-wrap items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-slate-50">
            {assigned.length === 0 && <span className="text-slate-400">Sin asignar</span>}
            {assigned.map((id) => {
              const p = profileById.get(id);
              return p ? (
                <span key={id} className="flex items-center gap-1.5 rounded-full bg-slate-100 py-0.5 pl-0.5 pr-2 text-xs">
                  <Avatar profile={p} size={20} /> {p.full_name || p.email}
                </span>
              ) : null;
            })}
          </div>
        )}
      >
        {() =>
          members.map((m) => (
            <MenuItem key={m.id} onClick={() => toggleAssignee(m.id)} active={assigned.includes(m.id)}>
              <Avatar profile={m} size={20} />
              <span className="flex-1 truncate">{m.full_name || m.email}</span>
              {assigned.includes(m.id) && <Check size={14} />}
            </MenuItem>
          ))
        }
      </Popover>

      <Label icon={<CalendarDays size={14} />}>Fechas</Label>
      <div className="flex items-center gap-2">
        <input
          type="date"
          className="input w-auto py-1"
          value={task.start_date ?? ""}
          max={task.due_date ?? undefined}
          onChange={(e) => onPatch({ start_date: e.target.value || null })}
          title="Inicio"
        />
        <span className="text-slate-400">→</span>
        <input
          type="date"
          className="input w-auto py-1"
          value={task.due_date ?? ""}
          min={task.start_date ?? undefined}
          onChange={(e) => onPatch({ due_date: e.target.value || null })}
          title="Entrega"
        />
      </div>

      <Label icon={<Flag size={14} />}>Prioridad</Label>
      <Popover trigger={() => <span className="inline-block cursor-pointer rounded-md px-1.5 py-1 hover:bg-slate-50"><PriorityFlag priority={task.priority} showLabel /></span>}>
        {(close) =>
          PRIORITIES.map((p) => (
            <MenuItem
              key={p.value}
              active={p.value === task.priority}
              onClick={() => {
                close();
                onPatch({ priority: p.value });
              }}
            >
              <PriorityFlag priority={p.value} showLabel />
            </MenuItem>
          ))
        }
      </Popover>

      <Label icon={<TagIcon size={14} />}>Etiquetas</Label>
      <Popover
        className="w-64"
        trigger={() => (
          <div className="flex min-h-8 cursor-pointer flex-wrap items-center gap-1 rounded-md px-1.5 py-1 hover:bg-slate-50">
            {taskTags.length === 0 && <span className="text-slate-400">Sin etiquetas</span>}
            {taskTags.map((id) => {
              const t = tagById.get(id);
              return t ? <TagChip key={id} tag={t} /> : null;
            })}
          </div>
        )}
      >
        {() => (
          <>
            <div className="max-h-56 overflow-y-auto">
              {tags.map((t) => (
                <MenuItem key={t.id} onClick={() => toggleTag(t.id)} active={taskTags.includes(t.id)}>
                  <TagChip tag={t} />
                  <span className="flex-1" />
                  {taskTags.includes(t.id) && <Check size={14} />}
                </MenuItem>
              ))}
            </div>
            <div className="mt-1 flex gap-1 border-t border-slate-100 p-1 pt-2">
              <input
                className="input py-1 text-xs"
                placeholder="Nueva etiqueta…"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && createTag()}
              />
              <button className="btn-outline px-2" onClick={createTag} title="Crear etiqueta">
                <Plus size={14} />
              </button>
            </div>
          </>
        )}
      </Popover>
    </div>
  );
}

function Label({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-slate-500">
      {icon} {children}
    </span>
  );
}

function Description({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <div>
      <SectionTitle>Descripción</SectionTitle>
      <textarea
        className="input min-h-28 resize-y leading-relaxed"
        placeholder="Brief, referencias, medidas, formatos de entrega…"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => onSave(v.trim())}
      />
    </div>
  );
}

function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h3 className="text-sm font-semibold text-slate-700">{children}</h3>
      {right}
    </div>
  );
}

/* ----------------------------------------------------------------------------- */

function Subtasks({
  taskId, items, onRun,
}: { taskId: string; items: Subtask[]; onRun: (p: PromiseLike<{ error: { message: string } | null }>) => Promise<void> }) {
  const supabase = createClient();
  const [title, setTitle] = useState("");
  const done = items.filter((s) => s.done).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;

  async function add() {
    if (!title.trim()) return;
    const pos = positionBetween(items[items.length - 1]?.position, null);
    setTitle("");
    await onRun(supabase.from("subtasks").insert({ task_id: taskId, title: title.trim(), position: pos }));
  }

  return (
    <div>
      <SectionTitle right={items.length > 0 && <span className="text-xs text-slate-400">{done}/{items.length}</span>}>
        Subtareas
      </SectionTitle>
      {items.length > 0 && (
        <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-green-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      <div className="space-y-0.5">
        {items.map((s) => (
          <div key={s.id} className="group flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-slate-50">
            <input
              type="checkbox"
              className="h-4 w-4 accent-green-600"
              checked={s.done}
              onChange={() => onRun(supabase.from("subtasks").update({ done: !s.done }).eq("id", s.id))}
            />
            <span className={cn("flex-1 text-sm", s.done && "text-slate-400 line-through")}>{s.title}</span>
            <button
              className="rounded p-0.5 text-slate-300 opacity-0 hover:text-red-500 group-hover:opacity-100"
              onClick={() => onRun(supabase.from("subtasks").delete().eq("id", s.id))}
              title="Borrar subtarea"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-1 flex items-center gap-2 px-1.5">
        <Plus size={14} className="text-slate-400" />
        <input
          className="flex-1 py-1 text-sm outline-none placeholder:text-slate-400"
          placeholder="Agregar subtarea y Enter"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------- */

function Attachments({
  taskId, items, onRun,
}: { taskId: string; items: Attachment[]; onRun: (p: PromiseLike<{ error: { message: string } | null }>) => Promise<void> }) {
  const supabase = createClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [link, setLink] = useState("");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [dragOver, setDragOver] = useState(false);

  // URLs firmadas para ver/descargar archivos del bucket privado.
  useEffect(() => {
    const paths = items.filter((a) => a.storage_path && !urls[a.id]);
    if (!paths.length) return;
    supabase.storage
      .from("attachments")
      .createSignedUrls(paths.map((a) => a.storage_path!), 60 * 60)
      .then(({ data }: { data: { signedUrl: string | null }[] | null }) => {
        if (!data) return;
        const next: Record<string, string> = {};
        data.forEach((d, i) => {
          if (d.signedUrl) next[paths[i].id] = d.signedUrl;
        });
        setUrls((u) => ({ ...u, ...next }));
      });
  }, [items, supabase, urls]);

  async function upload(files: FileList | File[]) {
    setUploading(true);
    for (const file of Array.from(files)) {
      const safe = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `${taskId}/${crypto.randomUUID()}-${safe}`;
      const { error } = await supabase.storage.from("attachments").upload(path, file, { contentType: file.type });
      if (error) {
        alert(`No se pudo subir ${file.name}: ${error.message}`);
        continue;
      }
      await onRun(
        supabase.from("attachments").insert({
          task_id: taskId, kind: "file", name: file.name, storage_path: path, mime_type: file.type, size_bytes: file.size,
        }),
      );
    }
    setUploading(false);
  }

  async function addLink() {
    let url = link.trim();
    if (!url) return;
    if (!/^https?:\/\//.test(url)) url = `https://${url}`;
    let name = url;
    try {
      const u = new URL(url);
      name = isFigmaUrl(url) ? decodeURIComponent(u.pathname.split("/")[3] ?? "Figma").replace(/-/g, " ") : u.hostname + u.pathname;
    } catch {
      return alert("Ese link no parece válido");
    }
    setLink("");
    await onRun(supabase.from("attachments").insert({ task_id: taskId, kind: isFigmaUrl(url) ? "figma" : "link", name, url }));
  }

  async function remove(a: Attachment) {
    if (!confirm(`¿Quitar "${a.name}"?`)) return;
    if (a.storage_path) await supabase.storage.from("attachments").remove([a.storage_path]);
    await onRun(supabase.from("attachments").delete().eq("id", a.id));
  }

  const figmas = items.filter((a) => a.kind === "figma");
  const others = items.filter((a) => a.kind !== "figma");

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files.length) upload(e.dataTransfer.files);
      }}
      className={cn("rounded-lg", dragOver && "bg-brand-50 ring-2 ring-brand-200")}
    >
      <SectionTitle
        right={
          <button className="btn-ghost px-2 py-1 text-xs" onClick={() => fileInput.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />} Subir archivo
          </button>
        }
      >
        Adjuntos y Figma
      </SectionTitle>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) upload(e.target.files);
          e.target.value = "";
        }}
      />

      {figmas.map((a) => (
        <div key={a.id} className="mb-3 overflow-hidden rounded-lg border border-slate-200">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-sm">
            <Figma size={15} className="text-pink-500" />
            <span className="flex-1 truncate font-medium">{a.name}</span>
            <a href={a.url!} target="_blank" rel="noreferrer" className="btn-ghost p-1" title="Abrir en Figma">
              <ExternalLink size={14} />
            </a>
            <button className="btn-ghost p-1 hover:text-red-500" onClick={() => remove(a)} title="Quitar">
              <Trash2 size={14} />
            </button>
          </div>
          <iframe src={figmaEmbedUrl(a.url!)} className="h-72 w-full bg-slate-50" allowFullScreen title={a.name} />
        </div>
      ))}

      {others.length > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {others.map((a) => {
            const href = a.kind === "file" ? urls[a.id] : a.url!;
            const isImage = a.mime_type?.startsWith("image/");
            return (
              <div key={a.id} className="group relative overflow-hidden rounded-lg border border-slate-200 bg-white">
                <a href={href} target="_blank" rel="noreferrer" className="block">
                  <div className="flex h-24 items-center justify-center bg-slate-50">
                    {isImage && href ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={href} alt={a.name} className="h-full w-full object-cover" />
                    ) : a.kind === "link" ? (
                      <Link2 size={24} className="text-slate-300" />
                    ) : (
                      <FileIcon size={24} className="text-slate-300" />
                    )}
                  </div>
                  <div className="px-2 py-1.5">
                    <p className="truncate text-xs font-medium">{a.name}</p>
                    <p className="text-[10px] text-slate-400">{a.kind === "file" ? formatBytes(a.size_bytes) : "Link"}</p>
                  </div>
                </a>
                <button
                  className="absolute right-1 top-1 rounded bg-white/90 p-1 text-slate-500 opacity-0 shadow hover:text-red-500 group-hover:opacity-100"
                  onClick={() => remove(a)}
                  title="Quitar"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Paperclip size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className="input py-1.5 pl-8"
            placeholder="Pegá un link de Figma o cualquier URL…"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addLink()}
          />
        </div>
        <button className="btn-outline" onClick={addLink} disabled={!link.trim()}>
          Agregar
        </button>
      </div>
      <p className="mt-1 text-[11px] text-slate-400">También podés arrastrar archivos acá.</p>
    </div>
  );
}

/* ----------------------------------------------------------------------------- */

const ACTION_TEXT: Record<string, (d: Record<string, string | null>) => string> = {
  created: () => "creó la tarea",
  status: (d) => `cambió el estado de "${d.from}" a "${d.to}"`,
  priority: (d) => `cambió la prioridad a ${PRIORITIES.find((p) => p.value === d.to)?.label ?? d.to}`,
  due_date: (d) => (d.to ? `puso entrega el ${d.to}` : "quitó la fecha de entrega"),
  start_date: (d) => (d.to ? `puso inicio el ${d.to}` : "quitó la fecha de inicio"),
  title: (d) => `renombró la tarea a "${d.to}"`,
  description: () => "editó la descripción",
  assigned: (d) => `asignó a ${d.user}`,
  unassigned: (d) => `quitó a ${d.user}`,
  attached: (d) => `adjuntó "${d.name}"`,
  subtask_done: (d) => `completó la subtarea "${d.title}"`,
};

function Feed({
  taskId, comments, activity, meId, onRun,
}: {
  taskId: string;
  comments: Comment[];
  activity: Activity[];
  meId: string;
  onRun: (p: PromiseLike<{ error: { message: string } | null }>) => Promise<void>;
}) {
  const supabase = createClient();
  const { profileById, me } = useWorkspace();
  const [body, setBody] = useState("");
  const [showActivity, setShowActivity] = useState(true);
  const [sending, setSending] = useState(false);

  const items = useMemo(() => {
    const all = [
      ...comments.map((c) => ({ type: "comment" as const, at: c.created_at, c })),
      ...(showActivity ? activity.map((a) => ({ type: "activity" as const, at: a.created_at, a })) : []),
    ];
    return all.sort((x, y) => x.at.localeCompare(y.at));
  }, [comments, activity, showActivity]);

  async function send() {
    if (!body.trim()) return;
    setSending(true);
    await onRun(supabase.from("comments").insert({ task_id: taskId, body: body.trim() }));
    setBody("");
    setSending(false);
  }

  return (
    <div className="border-t border-slate-200 bg-slate-50/70 px-6 py-5">
      <SectionTitle
        right={
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            <input type="checkbox" className="accent-brand-600" checked={showActivity} onChange={(e) => setShowActivity(e.target.checked)} />
            Mostrar actividad
          </label>
        }
      >
        Comentarios
      </SectionTitle>

      <div className="space-y-3">
        {items.map((item) =>
          item.type === "activity" ? (
            <div key={`a${item.a.id}`} className="flex items-center gap-2 pl-1 text-xs text-slate-500">
              <CircleDot size={12} className="text-slate-300" />
              <span>
                <b className="font-medium text-slate-600">{profileById.get(item.a.user_id ?? "")?.full_name ?? "Alguien"}</b>{" "}
                {(ACTION_TEXT[item.a.action] ?? (() => item.a.action))(item.a.details)}
              </span>
              <span className="text-slate-400">· {formatDistanceToNow(parseISO(item.at), { locale: es, addSuffix: true })}</span>
            </div>
          ) : (
            <div key={item.c.id} className="group flex gap-3">
              <Avatar profile={profileById.get(item.c.user_id)} size={28} />
              <div className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <div className="mb-0.5 flex items-center gap-2 text-xs">
                  <b className="font-semibold">{profileById.get(item.c.user_id)?.full_name ?? "Alguien"}</b>
                  <span className="text-slate-400">{formatDistanceToNow(parseISO(item.at), { locale: es, addSuffix: true })}</span>
                  {(item.c.user_id === meId || me.role === "admin") && (
                    <button
                      className="ml-auto text-slate-300 opacity-0 hover:text-red-500 group-hover:opacity-100"
                      onClick={() => confirm("¿Borrar comentario?") && onRun(supabase.from("comments").delete().eq("id", item.c.id))}
                      title="Borrar"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <p className="whitespace-pre-wrap break-words text-sm">{item.c.body}</p>
              </div>
            </div>
          ),
        )}
        {items.length === 0 && <p className="text-sm text-slate-400">Todavía no hay comentarios.</p>}
      </div>

      <div className="mt-4 flex gap-3">
        <Avatar profile={me} size={28} />
        <div className="flex-1 rounded-lg border border-slate-200 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
          <textarea
            className="w-full resize-none rounded-lg px-3 py-2 text-sm outline-none [field-sizing:content] min-h-16"
            placeholder="Escribí un comentario… (Ctrl/⌘ + Enter para enviar)"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
            }}
          />
          <div className="flex justify-end px-2 pb-2">
            <button className="btn-primary px-2.5 py-1 text-xs" onClick={send} disabled={!body.trim() || sending}>
              <Send size={12} /> Comentar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
