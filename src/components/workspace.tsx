"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Profile, Project, Space, Tag } from "@/lib/types";

interface WorkspaceCtx {
  me: Profile;
  profiles: Profile[];
  members: Profile[];
  profileById: Map<string, Profile>;
  tags: Tag[];
  tagById: Map<string, Tag>;
  spaces: Space[];
  projects: Project[];
  loaded: boolean;
  reload: () => Promise<void>;
}

const Ctx = createContext<WorkspaceCtx | null>(null);

export function useWorkspace() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useWorkspace fuera de WorkspaceProvider");
  return ctx;
}

export function WorkspaceProvider({ me: initialMe, children }: { me: Profile; children: ReactNode }) {
  const supabase = createClient();
  const [profiles, setProfiles] = useState<Profile[]>([initialMe]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const [p, t, s, pr] = await Promise.all([
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("tags").select("*").order("name"),
      supabase.from("spaces").select("*").order("position").order("created_at"),
      supabase.from("projects").select("*").order("position").order("created_at"),
    ]);
    if (p.data) setProfiles(p.data);
    if (t.data) setTags(t.data);
    if (s.data) setSpaces(s.data);
    if (pr.data) setProjects(pr.data);
    setLoaded(true);
  }, [supabase]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
    const channel = supabase
      .channel("workspace")
      .on("postgres_changes", { event: "*", schema: "public", table: "spaces" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "projects" }, reload)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, reload]);

  const value = useMemo<WorkspaceCtx>(() => {
    const me = profiles.find((p) => p.id === initialMe.id) ?? initialMe;
    return {
      me,
      profiles,
      members: profiles.filter((p) => p.role !== "pending"),
      profileById: new Map(profiles.map((p) => [p.id, p])),
      tags,
      tagById: new Map(tags.map((t) => [t.id, t])),
      spaces,
      projects,
      loaded,
      reload,
    };
  }, [profiles, tags, spaces, projects, loaded, reload, initialMe]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
