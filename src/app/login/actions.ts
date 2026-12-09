"use server";

import { createHmac } from "node:crypto";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type LoginState = { error?: string };

const EMAIL_DOMAIN = "equipo.tablero";

function slugify(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");
}

/**
 * Login solo con nombre: cada nombre se traduce a un usuario interno de Supabase
 * (email ficticio + contraseña derivada en el servidor). No se manda ningún mail.
 */
export async function loginWithName(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const slug = slugify(name);
  if (!slug) return { error: "Escribí tu nombre" };
  if (name.length > 60) return { error: "El nombre es muy largo" };

  const email = `${slug}@${EMAIL_DOMAIN}`;
  const password = createHmac("sha256", `${process.env.SUPABASE_SECRET_KEY}:tablero-login`)
    .update(email)
    .digest("hex");

  const supabase = await createClient();

  let { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    const admin = createAdminClient();
    // Primera vez con este nombre: creamos el usuario ya confirmado.
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    });

    if (created.error) {
      // Ya existía pero con otra contraseña (ej. se rotó la secret key): la reseteamos.
      const existing = await findUserByEmail(admin, email);
      if (!existing) return { error: `No pudimos entrar: ${created.error.message}` };
      const upd = await admin.auth.admin.updateUserById(existing, { password });
      if (upd.error) return { error: `No pudimos entrar: ${upd.error.message}` };
    }

    ({ error } = await supabase.auth.signInWithPassword({ email, password }));
    if (error) return { error: `No pudimos entrar: ${error.message}` };
  }

  redirect("/");
}

async function findUserByEmail(admin: ReturnType<typeof createAdminClient>, email: string) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data.users.length) return null;
    const u = data.users.find((x) => x.email?.toLowerCase() === email);
    if (u) return u.id;
    if (data.users.length < 200) return null;
  }
  return null;
}
