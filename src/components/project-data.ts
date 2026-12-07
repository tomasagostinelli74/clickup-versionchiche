"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { TASK_SELECT, type Status, type Task } from "@/lib/types";

/** Carga estados y tareas de un proyecto y los mantiene en vivo con Realtime. */
export function useProjectData(projectId: string) {
  const supabase = createClient();
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const [s, t] = await Promise.all([
      supabase.from("statuses").select("*").eq("project_id", projectId).order("position"),
      supabase.from("tasks").select(TASK_SELECT).eq("project_id", projectId).order("position"),
    ]);
    if (s.error || t.error) setError((s.error || t.error)!.message);
    if (s.data) setStatuses(s.data);
    if (t.data) setTasks(t.data as Task[]);
    setLoading(false);
  }, [supabase, projectId]);

  // Agrupa ráfagas de eventos realtime en una sola recarga.
  const scheduleReload = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(load, 250);
  }, [load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const channel = supabase
      .channel(`project-${projectId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `project_id=eq.${projectId}` }, scheduleReload)
      .on("postgres_changes", { event: "*", schema: "public", table: "statuses", filter: `project_id=eq.${projectId}` }, scheduleReload)
      .on("postgres_changes", { event: "*", schema: "public", table: "task_assignees" }, scheduleReload)
      .on("postgres_changes", { event: "*", schema: "public", table: "task_tags" }, scheduleReload)
      .on("postgres_changes", { event: "*", schema: "public", table: "subtasks" }, scheduleReload)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments" }, scheduleReload)
      .on("postgres_changes", { event: "*", schema: "public", table: "attachments" }, scheduleReload)
      .subscribe();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [supabase, projectId, load, scheduleReload]);

  /** Actualización optimista de una tarea + persistencia. */
  const updateTask = useCallback(
    async (id: string, patch: Partial<Pick<Task, "status_id" | "position" | "title" | "description" | "priority" | "start_date" | "due_date">>) => {
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      const { error } = await supabase.from("tasks").update(patch).eq("id", id);
      if (error) {
        alert(`No se pudo guardar: ${error.message}`);
        load();
      }
    },
    [supabase, load],
  );

  const createTask = useCallback(
    async (input: { title: string; status_id: string; due_date?: string | null; start_date?: string | null }) => {
      const inStatus = tasks.filter((t) => t.status_id === input.status_id);
      const maxPos = inStatus.reduce((m, t) => Math.max(m, t.position), 0);
      const { data, error } = await supabase
        .from("tasks")
        .insert({ ...input, project_id: projectId, position: maxPos + 1000 })
        .select(TASK_SELECT)
        .single();
      if (error) {
        alert(`No se pudo crear la tarea: ${error.message}`);
        return null;
      }
      setTasks((prev) => [...prev, data as Task]);
      return data as Task;
    },
    [supabase, projectId, tasks],
  );

  return { statuses, tasks, loading, error, reload: load, updateTask, createTask };
}

export type ProjectData = ReturnType<typeof useProjectData>;
