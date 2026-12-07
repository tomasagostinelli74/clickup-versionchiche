import { Suspense } from "react";
import { ProjectView } from "@/components/project-view";

export default async function ProjectPage({ params }: PageProps<"/p/[projectId]">) {
  const { projectId } = await params;
  return (
    <Suspense>
      <ProjectView key={projectId} projectId={projectId} />
    </Suspense>
  );
}
