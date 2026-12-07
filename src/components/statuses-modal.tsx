"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Status, Task } from "@/lib/types";
import { COLORS } from "@/lib/utils";
import { ColorPicker, Modal, Popover, StatusDot } from "./ui";

export function StatusesModal({
  open, onClose, projectId, statuses, tasks, onChanged,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  statuses: Status[];
  tasks: Task[];
  onChanged: () => void;
}) {
  const supabase = createClient();
  const [name, setName] = useState("");

  async function run(p: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await p;
    if (error) alert(error.message);
    onChanged();
  }

  async function swap(a: Status, b: Status) {
    await Promise.all([
      supabase.from("statuses").update({ position: b.position }).eq("id", a.id),
      supabase.from("statuses").update({ position: a.position }).eq("id", b.id),
    ]);
    onChanged();
  }

  async function add() {
    if (!name.trim()) return;
    const last = statuses[statuses.length - 1];
    setName("");
    await run(
      supabase.from("statuses").insert({
        project_id: projectId,
        name: name.trim(),
        color: COLORS[statuses.length % COLORS.length],
        position: (last?.position ?? 0) + 1,
      }),
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="Estados del proyecto" width="max-w-lg">
      <div className="space-y-1.5">
        {statuses.map((s, i) => {
          const count = tasks.filter((t) => t.status_id === s.id).length;
          return (
            <div key={s.id} className="flex items-center gap-2 rounded-md border border-slate-200 px-2 py-1.5">
              <Popover trigger={() => <span className="block cursor-pointer p-1"><StatusDot color={s.color} size={14} /></span>}>
                {(close) => (
                  <div className="w-48 p-2">
                    <ColorPicker
                      colors={[...COLORS, "#94a3b8", "#22c55e", "#f59e0b", "#3b82f6", "#ef4444"]}
                      value={s.color}
                      onChange={(color) => {
                        close();
                        run(supabase.from("statuses").update({ color }).eq("id", s.id));
                      }}
                    />
                  </div>
                )}
              </Popover>
              <input
                className="flex-1 text-sm outline-none"
                defaultValue={s.name}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v && v !== s.name) run(supabase.from("statuses").update({ name: v }).eq("id", s.id));
                }}
              />
              <label className="flex items-center gap-1 text-xs text-slate-500" title="Las tareas en este estado cuentan como terminadas">
                <input
                  type="checkbox"
                  className="accent-green-600"
                  checked={s.is_done}
                  onChange={() => run(supabase.from("statuses").update({ is_done: !s.is_done }).eq("id", s.id))}
                />
                Terminado
              </label>
              <span className="w-8 text-right text-xs text-slate-400">{count}</span>
              <button className="btn-ghost p-1" disabled={i === 0} onClick={() => swap(s, statuses[i - 1])} title="Subir">
                <ArrowUp size={13} />
              </button>
              <button className="btn-ghost p-1" disabled={i === statuses.length - 1} onClick={() => swap(s, statuses[i + 1])} title="Bajar">
                <ArrowDown size={13} />
              </button>
              <button
                className="btn-ghost p-1 hover:text-red-500"
                disabled={count > 0 || statuses.length <= 1}
                title={count > 0 ? "Mové las tareas a otro estado antes de borrarlo" : "Borrar estado"}
                onClick={() => confirm(`¿Borrar el estado "${s.name}"?`) && run(supabase.from("statuses").delete().eq("id", s.id))}
              >
                <Trash2 size={13} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          className="input py-1.5"
          placeholder="Nuevo estado (ej: Esperando cliente)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button className="btn-primary" onClick={add} disabled={!name.trim()}>
          <Plus size={14} /> Agregar
        </button>
      </div>
    </Modal>
  );
}
