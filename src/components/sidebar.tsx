"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  ChevronDown, ChevronRight, LayoutGrid, LogOut, MoreHorizontal, Plus, Users, Pencil, Trash2, Hash,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { COLORS, cn } from "@/lib/utils";
import { Avatar, ColorPicker, MenuItem, Modal, Popover } from "./ui";
import { useWorkspace } from "./workspace";

type Editing =
  | { kind: "space"; id?: string; name: string; color: string }
  | { kind: "project"; id?: string; spaceId: string; name: string; color: string; description: string }
  | null;

export function Sidebar() {
  const supabase = createClient();
  const router = useRouter();
  const pathname = usePathname();
  const { me, spaces, projects, reload } = useWorkspace();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<Editing>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    if (editing.kind === "space") {
      const row = { name: editing.name.trim(), color: editing.color };
      if (editing.id) await supabase.from("spaces").update(row).eq("id", editing.id);
      else await supabase.from("spaces").insert({ ...row, position: Date.now() / 1000 });
    } else {
      const row = {
        name: editing.name.trim(),
        color: editing.color,
        description: editing.description.trim() || null,
      };
      if (editing.id) {
        await supabase.from("projects").update(row).eq("id", editing.id);
      } else {
        const { data } = await supabase
          .from("projects")
          .insert({ ...row, space_id: editing.spaceId, position: Date.now() / 1000 })
          .select("id")
          .single();
        if (data) router.push(`/p/${data.id}`);
      }
    }
    setSaving(false);
    setEditing(null);
    reload();
  }

  async function removeSpace(id: string) {
    if (!confirm("¿Borrar este espacio con todos sus proyectos y tareas?")) return;
    await supabase.from("spaces").delete().eq("id", id);
    reload();
    router.push("/");
  }

  async function removeProject(id: string) {
    if (!confirm("¿Borrar este proyecto y todas sus tareas?")) return;
    await supabase.from("projects").delete().eq("id", id);
    reload();
    if (pathname.startsWith(`/p/${id}`)) router.push("/");
  }

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-50/70">
      <Link href="/" className="flex items-center gap-2 px-4 py-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
          <LayoutGrid size={16} />
        </span>
        <span className="font-semibold">Tablero de Diseño</span>
      </Link>

      <div className="flex items-center justify-between px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        Espacios
        <button
          className="rounded p-0.5 hover:bg-slate-200 hover:text-slate-600"
          title="Nuevo espacio"
          onClick={() => setEditing({ kind: "space", name: "", color: COLORS[0] })}
        >
          <Plus size={14} />
        </button>
      </div>

      <nav className="scrollbar-thin flex-1 overflow-y-auto px-2 pb-4">
        {spaces.map((space) => {
          const isCollapsed = collapsed[space.id];
          const spaceProjects = projects.filter((p) => p.space_id === space.id);
          return (
            <div key={space.id} className="mb-1">
              <div className="group flex items-center gap-1 rounded-md px-1 py-1 hover:bg-slate-200/60">
                <button
                  onClick={() => setCollapsed((c) => ({ ...c, [space.id]: !c[space.id] }))}
                  className="flex flex-1 items-center gap-1.5 text-left text-sm font-medium"
                >
                  {isCollapsed ? <ChevronRight size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white"
                    style={{ background: space.color }}
                  >
                    {space.name[0]?.toUpperCase()}
                  </span>
                  <span className="truncate">{space.name}</span>
                </button>
                <button
                  className="rounded p-0.5 text-slate-400 opacity-0 hover:bg-slate-300 hover:text-slate-700 group-hover:opacity-100"
                  title="Nuevo proyecto"
                  onClick={() =>
                    setEditing({ kind: "project", spaceId: space.id, name: "", color: space.color, description: "" })
                  }
                >
                  <Plus size={14} />
                </button>
                <Popover
                  align="right"
                  trigger={() => (
                    <span className="block rounded p-0.5 text-slate-400 opacity-0 hover:bg-slate-300 hover:text-slate-700 group-hover:opacity-100">
                      <MoreHorizontal size={14} />
                    </span>
                  )}
                >
                  {(close) => (
                    <>
                      <MenuItem
                        onClick={() => {
                          close();
                          setEditing({ kind: "space", id: space.id, name: space.name, color: space.color });
                        }}
                      >
                        <Pencil size={14} /> Editar espacio
                      </MenuItem>
                      <MenuItem
                        danger
                        onClick={() => {
                          close();
                          removeSpace(space.id);
                        }}
                      >
                        <Trash2 size={14} /> Borrar espacio
                      </MenuItem>
                    </>
                  )}
                </Popover>
              </div>

              {!isCollapsed && (
                <div className="ml-4 border-l border-slate-200 pl-2">
                  {spaceProjects.map((project) => {
                    const active = pathname.startsWith(`/p/${project.id}`);
                    return (
                      <div
                        key={project.id}
                        className={cn(
                          "group flex items-center rounded-md pr-1 text-sm",
                          active ? "bg-brand-100 text-brand-700" : "text-slate-600 hover:bg-slate-200/60",
                        )}
                      >
                        <Link href={`/p/${project.id}`} className="flex flex-1 items-center gap-2 truncate px-2 py-1.5">
                          <Hash size={13} style={{ color: project.color }} />
                          <span className="truncate">{project.name}</span>
                        </Link>
                        <Popover
                          align="right"
                          trigger={() => (
                            <span className="block rounded p-0.5 text-slate-400 opacity-0 hover:bg-slate-300 group-hover:opacity-100">
                              <MoreHorizontal size={14} />
                            </span>
                          )}
                        >
                          {(close) => (
                            <>
                              <MenuItem
                                onClick={() => {
                                  close();
                                  setEditing({
                                    kind: "project",
                                    id: project.id,
                                    spaceId: project.space_id,
                                    name: project.name,
                                    color: project.color,
                                    description: project.description ?? "",
                                  });
                                }}
                              >
                                <Pencil size={14} /> Editar proyecto
                              </MenuItem>
                              <MenuItem
                                danger
                                onClick={() => {
                                  close();
                                  removeProject(project.id);
                                }}
                              >
                                <Trash2 size={14} /> Borrar proyecto
                              </MenuItem>
                            </>
                          )}
                        </Popover>
                      </div>
                    );
                  })}
                  {spaceProjects.length === 0 && (
                    <p className="px-2 py-1.5 text-xs text-slate-400">Sin proyectos todavía</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-2">
        <Link
          href="/team"
          className={cn(
            "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm",
            pathname === "/team" ? "bg-brand-100 text-brand-700" : "text-slate-600 hover:bg-slate-200/60",
          )}
        >
          <Users size={15} /> Equipo
        </Link>
        <div className="mt-1 flex items-center gap-2 px-2 py-1.5">
          <Avatar profile={me} size={26} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{me.full_name || me.email}</p>
            <p className="truncate text-[11px] text-slate-400">{me.role === "admin" ? "Admin" : "Miembro"}</p>
          </div>
          <form action="/auth/signout" method="post">
            <button className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700" title="Cerrar sesión">
              <LogOut size={15} />
            </button>
          </form>
        </div>
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={
          editing?.kind === "space"
            ? editing.id ? "Editar espacio" : "Nuevo espacio"
            : editing?.id ? "Editar proyecto" : "Nuevo proyecto"
        }
      >
        {editing && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Nombre</label>
              <input
                autoFocus
                className="input"
                value={editing.name}
                placeholder={editing.kind === "space" ? "Ej: Clientes, Marca propia…" : "Ej: Rebranding Acme"}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
            </div>
            {editing.kind === "project" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Descripción</label>
                <textarea
                  className="input min-h-20"
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Color</label>
              <ColorPicker colors={COLORS} value={editing.color} onChange={(color) => setEditing({ ...editing, color })} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
                Cancelar
              </button>
              <button className="btn-primary" disabled={saving || !editing.name.trim()}>
                Guardar
              </button>
            </div>
          </form>
        )}
      </Modal>
    </aside>
  );
}
