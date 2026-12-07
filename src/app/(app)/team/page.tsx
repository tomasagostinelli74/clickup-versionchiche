"use client";

import { useCallback, useEffect, useState } from "react";
import { MailPlus, Trash2 } from "lucide-react";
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
  const [invites, setInvites] = useState<{ email: string; created_at: string }[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState(me.full_name ?? "");

  const loadInvites = useCallback(async () => {
    if (!isAdmin) return;
    const { data } = await supabase.from("allowed_emails").select("email, created_at").order("created_at", { ascending: false });
    setInvites(data ?? []);
  }, [supabase, isAdmin]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadInvites();
  }, [loadInvites]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!value) return;
    const { error } = await supabase.from("allowed_emails").insert({ email: value, invited_by: me.id });
    if (error) return alert(error.code === "23505" ? "Ese email ya está invitado" : error.message);
    setEmail("");
    loadInvites();
    reload();
  }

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
          <p className="text-sm text-slate-500">Quién tiene acceso al tablero.</p>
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

        {isAdmin && (
          <section className="rounded-xl border border-slate-200 p-5">
            <h2 className="mb-1 font-medium">Invitar al equipo</h2>
            <p className="mb-3 text-sm text-slate-500">
              Agregá el email y pasale el link de la app: cuando entre con magic link va a tener acceso directo.
            </p>
            <form onSubmit={invite} className="flex gap-2">
              <input
                type="email"
                className="input"
                placeholder="disenador@estudio.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button className="btn-primary shrink-0" disabled={!email.trim()}>
                <MailPlus size={15} /> Invitar
              </button>
            </form>
            {invites.length > 0 && (
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {invites.map((i) => {
                  const joined = profiles.some((p) => p.email.toLowerCase() === i.email.toLowerCase());
                  return (
                    <li key={i.email} className="flex items-center gap-2 py-1.5">
                      <span className="flex-1">{i.email}</span>
                      <span className={joined ? "text-xs text-green-600" : "text-xs text-slate-400"}>
                        {joined ? "Ya entró" : "Todavía no entró"}
                      </span>
                      <button
                        className="btn-ghost p-1 hover:text-red-500"
                        title="Quitar invitación"
                        onClick={async () => {
                          await supabase.from("allowed_emails").delete().eq("email", i.email);
                          loadInvites();
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {isAdmin && pending.length > 0 && (
          <section className="rounded-xl border border-amber-200 bg-amber-50/50 p-5">
            <h2 className="mb-3 font-medium">Pidieron acceso</h2>
            <ul className="space-y-2">
              {pending.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <Avatar profile={p} size={28} />
                  <span className="flex-1 text-sm">{p.email}</span>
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
                  <p className="truncate text-xs text-slate-400">{p.email}</p>
                </div>
                {isAdmin && p.id !== me.id ? (
                  <select
                    className="input w-auto py-1 text-xs"
                    value={p.role}
                    onChange={(e) => setRole(p.id, e.target.value as Role)}
                  >
                    <option value="admin">Admin</option>
                    <option value="member">Miembro</option>
                    <option value="pending">Quitar acceso</option>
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
