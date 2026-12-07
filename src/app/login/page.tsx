"use client";

import { useEffect, useState } from "react";
import { Mail, LayoutGrid, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  // Si el callback del magic link falló, viene el motivo en ?error=
  useEffect(() => {
    const msg = new URLSearchParams(window.location.search).get("error");
    if (msg) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError(`No pudimos iniciar sesión: ${msg}. Pedí un link nuevo.`);
      setState("error");
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setError(error.message);
      setState("error");
    } else {
      setState("sent");
    }
  }

  return (
    <main className="flex min-h-full items-center justify-center bg-gradient-to-br from-brand-50 via-white to-pink-50 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-brand-100/50">
        <div className="mb-6 flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white">
            <LayoutGrid size={18} />
          </div>
          <div>
            <h1 className="text-lg font-semibold">Tablero de Diseño</h1>
            <p className="text-xs text-slate-500">Entrá con tu email del equipo</p>
          </div>
        </div>

        {state === "sent" ? (
          <div className="rounded-lg bg-brand-50 p-4 text-sm text-brand-700">
            <p className="font-medium">¡Revisá tu mail!</p>
            <p className="mt-1">
              Te mandamos un link a <b>{email}</b>. Abrilo en este mismo navegador para entrar.
            </p>
            <button className="mt-3 text-xs underline" onClick={() => setState("idle")}>
              Usar otro email
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-sm font-medium text-slate-700" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoFocus
              className="input"
              placeholder="vos@estudio.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button className="btn-primary w-full py-2" disabled={state === "sending"}>
              {state === "sending" ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
              Enviarme el link mágico
            </button>
            {state === "error" && <p className="text-sm text-red-600">{error}</p>}
          </form>
        )}
      </div>
    </main>
  );
}
