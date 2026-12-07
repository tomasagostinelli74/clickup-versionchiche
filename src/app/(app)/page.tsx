"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { FolderPlus, Loader2 } from "lucide-react";
import { useWorkspace } from "@/components/workspace";

export default function Home() {
  const { projects, loaded } = useWorkspace();
  const router = useRouter();
  const first = projects[0];

  useEffect(() => {
    if (first) router.replace(`/p/${first.id}`);
  }, [first, router]);

  if (!loaded || first) {
    return (
      <div className="flex flex-1 items-center justify-center text-slate-400">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-slate-500">
      <FolderPlus size={32} className="text-slate-300" />
      <p className="font-medium text-slate-700">Todavía no hay proyectos</p>
      <p className="text-sm">Creá un espacio y un proyecto desde la barra lateral para empezar.</p>
    </div>
  );
}
