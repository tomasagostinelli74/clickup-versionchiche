"use client";

import { useActionState } from "react";
import { ArrowRight, LayoutGrid, Loader2 } from "lucide-react";
import { loginWithName, type LoginState } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginWithName, {});

  return (
    <main className="flex min-h-full items-center justify-center bg-gradient-to-br from-brand-50 via-white to-pink-50 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-brand-100/50">
        <div className="mb-6 flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white">
            <LayoutGrid size={18} />
          </div>
          <div>
            <h1 className="text-lg font-semibold">Tablero de Diseño</h1>
            <p className="text-xs text-slate-500">Escribí tu nombre y entrá</p>
          </div>
        </div>

        <form action={action} className="space-y-3">
          <label className="block text-sm font-medium text-slate-700" htmlFor="name">
            ¿Cómo te llamás?
          </label>
          <input
            id="name"
            name="name"
            required
            autoFocus
            autoComplete="name"
            maxLength={60}
            className="input"
            placeholder="Ej: Tomás"
          />
          <button className="btn-primary w-full py-2" disabled={pending}>
            {pending ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
            Entrar
          </button>
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <p className="text-xs text-slate-400">Usá siempre el mismo nombre para volver a tu cuenta.</p>
        </form>
      </div>
    </main>
  );
}
