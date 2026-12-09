"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Role } from "@/lib/types";
import { COLORS } from "@/lib/utils";
import { Avatar, ColorPicker } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";

const ROLE_LABEL: Record<Role, string> = { admin: "Admin", member: "Miembro", pending: "Pendiente" };

export default function TeamPage() {
  const supabase = createClient();
  const { me, profiles, reload } = useWorkspace();
  const isAdmin = me.role === "admin";
  const [name, setName] = useState(me.full_name ?? "");

  async function setRole(id: string, role: Role) {
    const { error } = await supabase.rpc("set_member_role", { target: id, new_role: role });
    if (error) alert(error.message);
    reload();
  }

  async function saveProfile(patch: { full_name?: string; color?: string }) {
    const { error } = await supabase.from("profiles").update(patch).eq("id", me.id);
    if (error) alert(error.message);
    reload();
  }

  const pending = profiles.filter((p) => p.role === "pending");
  const active = profiles.filter((p) => p.role !== "pending");

  return (
    <div className="scrollbar-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-8 px-6 py-8">
        <header>
          <h1 className="text-xl font-semibold">Equipo</h1>
          <p className="text-sm text-slate-500">Cualquiera entra escribiendo su nombre en la pantalla de inicio.</p>
        </header>

        <section className="rounded-xl border border-slate-200 p-5">
          <h2 className="mb-3 font-medium">Tu perfil</h2>
          <div className="flex items-start gap-4">
            <Avatar profile={me} size={48} />
            <div className="flex-1 space-y-3">
              <input
                className="input"
                value={name}
                placeholder="Tu nombre"
                onChange={(e) => setName(e.target.value)}
                onBlur={() => name.trim() && name !== me.full_name && saveProfile({ full_name: name.trim() })}
              />
              <ColorPicker colors={COLORS} value={me.color} onChange={(color) => saveProfile({ color })} />
            </div>
          </div>
        </section>


        {isAdmin && pending.length > 0 && (
          <section className="rounded-xl border border-amber-200 bg-amber-50/50 p-5">
            <h2 className="mb-3 font-medium">Pidieron acceso</h2>
            <ul className="space-y-2">
              {pending.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <Avatar profile={p} size={28} />
                  <span className="flex-1 text-sm">{p.full_name || p.email}</span>
                  <button className="btn-primary" onClick={() => setRole(p.id, "member")}>
                    Aprobar
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-xl border border-slate-200 p-5">
          <h2 className="mb-3 font-medium">Miembros ({active.length})</h2>
          <ul className="divide-y divide-slate-100">
            {active.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <Avatar profile={p} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.full_name || p.email}</p>
                                  </div>
                {isAdmin && p.id !== me.id ? (
                  <select
                    className="input w-auto py-1 text-xs"
                    value={p.role}
                    onChange={(e) => setRole(p.id, e.target.value as Role)}
                  >
                    <option value="admin">Admin</option>
                    <option value="member">Miembro</option>
                    <option value="pending">Bloquear</option>
                  </select>
                ) : (
                  <span className="text-xs text-slate-500">{ROLE_LABEL[p.role]}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
