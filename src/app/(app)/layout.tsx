import { redirect } from "next/navigation";
import { Clock, DatabaseZap } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar";
import { WorkspaceProvider } from "@/components/workspace";
import type { Profile } from "@/lib/types";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle<Profile>();

  if (!profile) {
    return (
      <Notice icon={<DatabaseZap size={22} />} title="No encontramos tu perfil">
        Parece que la base todavía no tiene el esquema. Corré <code>supabase/migrations/0001_init.sql</code> en el
        SQL Editor de Supabase y volvé a entrar.
        {error && <span className="mt-2 block text-xs text-red-500">{error.message}</span>}
      </Notice>
    );
  }

  if (profile.role === "pending") {
    return (
      <Notice icon={<Clock size={22} />} title="Tu acceso está pendiente">
        Entraste como <b>{profile.full_name ?? profile.email}</b>, pero un admin todavía no te aprobó. Pedile que
        lo haga desde la sección <b>Equipo</b> y recargá esta página.
      </Notice>
    );
  }

  return (
    <WorkspaceProvider me={profile}>
      <div className="flex h-full">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </div>
    </WorkspaceProvider>
  );
}

function Notice({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          {icon}
        </div>
        <h1 className="mb-2 text-lg font-semibold">{title}</h1>
        <p className="text-sm text-slate-600">{children}</p>
        <form action="/auth/signout" method="post" className="mt-5">
          <button className="btn-outline">Cerrar sesión</button>
        </form>
      </div>
    </div>
  );
}
