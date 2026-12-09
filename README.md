# Tablero de Diseño

Gestor de tareas estilo ClickUp para el equipo de diseño. Next.js 16 + Tailwind 4 + Supabase (Postgres, Auth, Storage y Realtime). Se deploya en Vercel.

## Qué tiene

- **Espacios → Proyectos → Tareas**, con estados configurables por proyecto (por defecto: Por hacer, En diseño, En revisión, Cambios, Aprobado).
- **Vistas**: Kanban con drag & drop, Lista agrupada y ordenable, Calendario (arrastrar para cambiar la entrega) y Timeline/Gantt (mover y estirar barras).
- **Tareas**: varios asignados, prioridad, fecha de inicio y de entrega, etiquetas, subtareas con progreso, descripción.
- **Adjuntos** a un bucket privado de Supabase Storage (con preview de imágenes), **links de Figma con preview embebido** y links comunes.
- **Comentarios e historial de actividad**: cada cambio de estado, prioridad, fechas, asignación, etc. queda registrado solo.
- **Tiempo real**: lo que mueve un compañero aparece al instante.
- **Login solo con el nombre**, sin mails ni contraseñas: el primero que entra es admin y el resto entra como miembro (un admin puede bloquear a alguien desde Equipo).
- Filtros por asignado, prioridad, etiqueta, búsqueda y "Mis tareas".

## Puesta en marcha

### 1. Base de datos

En Supabase → **SQL Editor**, pegá y ejecutá todo [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql). Crea tablas, permisos (RLS), el bucket `attachments`, Realtime y un espacio/proyecto de ejemplo.

### 2. Login por nombre

Corré también [`supabase/migrations/0002_login_por_nombre.sql`](supabase/migrations/0002_login_por_nombre.sql) (hace que todos los que entran sean miembros). No hace falta configurar mails: la app crea los usuarios del lado del servidor con la secret key y no envía nada.

> El acceso es abierto: quien tenga el link y escriba un nombre, entra. Usá siempre el mismo nombre para volver a tu cuenta.

### 3. Variables de entorno

| Variable | Dónde está |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys → **Publishable key** (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | Project Settings → API Keys → **Secret key**. Solo se usa en el servidor para crear los usuarios; marcala como *Sensitive* en Vercel. Si la rotás, actualizala acá y redeployá. |

### 4. Deploy en Vercel

1. Vercel → **Add New → Project** → importá este repo.
2. Framework: Next.js (se detecta solo). Cargá las 3 variables de entorno.
3. Deploy.

### 5. Primer ingreso

Entrá escribiendo tu nombre: el primer usuario queda como **admin**. Pasale el link al equipo y que cada uno entre con su nombre.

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
    login/                 pantalla de login por nombre (server action)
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
