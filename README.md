# Tablero de Diseño

Gestor de tareas estilo ClickUp para el equipo de diseño. Next.js 16 + Tailwind 4 + Supabase (Postgres, Auth, Storage y Realtime). Se deploya en Vercel.

## Qué tiene

- **Espacios → Proyectos → Tareas**, con estados configurables por proyecto (por defecto: Por hacer, En diseño, En revisión, Cambios, Aprobado).
- **Vistas**: Kanban con drag & drop, Lista agrupada y ordenable, Calendario (arrastrar para cambiar la entrega) y Timeline/Gantt (mover y estirar barras).
- **Tareas**: varios asignados, prioridad, fecha de inicio y de entrega, etiquetas, subtareas con progreso, descripción.
- **Adjuntos** a un bucket privado de Supabase Storage (con preview de imágenes), **links de Figma con preview embebido** y links comunes.
- **Comentarios e historial de actividad**: cada cambio de estado, prioridad, fechas, asignación, etc. queda registrado solo.
- **Tiempo real**: lo que mueve un compañero aparece al instante.
- **Login con magic link** y control de acceso: el primer usuario es admin; los demás entran si un admin invitó su email (si no, quedan "pendientes" hasta que los aprueben).
- Filtros por asignado, prioridad, etiqueta, búsqueda y "Mis tareas".

## Puesta en marcha

### 1. Base de datos

En Supabase → **SQL Editor**, pegá y ejecutá todo [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql). Crea tablas, permisos (RLS), el bucket `attachments`, Realtime y un espacio/proyecto de ejemplo.

### 2. Auth (magic link)

En Supabase → **Authentication → URL Configuration**:

- **Site URL**: la URL de Vercel (ej. `https://clickup-versionchiche.vercel.app`).
- **Redirect URLs**: agregá `https://TU-DOMINIO.vercel.app/auth/callback`, `https://*-TU-USUARIO.vercel.app/auth/callback` (previews) y `http://localhost:3000/auth/callback`.

> ⚠️ El servidor de mail que trae Supabase por defecto tiene un límite muy bajo de envíos por hora y puede solo mandar a emails de miembros de tu organización de Supabase. Para que todo el equipo reciba el link, configurá un SMTP propio en **Authentication → Emails → SMTP Settings** (Resend, Postmark, SendGrid, Gmail…).

El link se tiene que abrir **en el mismo navegador** desde el que se pidió.

### 3. Variables de entorno

| Variable | Dónde está |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys → **Publishable key** (`sb_publishable_…`) |

Nunca uses la *secret key* en esta app: es de administrador y saltea la seguridad.

### 4. Deploy en Vercel

1. Vercel → **Add New → Project** → importá este repo.
2. Framework: Next.js (se detecta solo). Cargá las 2 variables de entorno.
3. Deploy. Después actualizá la Site URL / Redirect URLs de Supabase con el dominio final.

### 5. Primer ingreso

Entrá con tu email: el primer usuario queda como **admin**. Desde **Equipo** invitás los emails de tu equipo; cuando entren con magic link ya tienen acceso.

## Desarrollo local

```bash
cp .env.example .env.local   # completar con tus claves
npm install
npm run dev
```

## Estructura

```
src/
  app/
    login/                 pantalla de login (magic link)
    auth/callback/         intercambio del código del magic link por la sesión
    (app)/                 rutas protegidas: layout con sidebar
      p/[projectId]/       vista de proyecto (?view=list|calendar|timeline, ?task=id)
      team/                perfil, invitaciones y roles
  components/
    views/                 kanban, list, calendar, timeline
    task-drawer.tsx        detalle de tarea
  lib/supabase/            clientes browser/server
  proxy.ts                 refresca la sesión y protege rutas
supabase/migrations/       esquema SQL
```
