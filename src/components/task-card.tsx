"use client";

import { CalendarDays, CheckSquare, MessageSquare, Paperclip } from "lucide-react";
import type { Task } from "@/lib/types";
import { cn, fmtDate, isOverdue } from "@/lib/utils";
import { AvatarStack, PriorityFlag, TagChip } from "./ui";
import { useWorkspace } from "./workspace";

export function TaskCard({ task, done, className }: { task: Task; done?: boolean; className?: string }) {
  const { profileById, tagById } = useWorkspace();
  const people = task.task_assignees.map((a) => profileById.get(a.user_id)).filter((p) => !!p);
  const tags = task.task_tags.map((t) => tagById.get(t.tag_id)).filter((t) => !!t);
  const subDone = task.subtasks.filter((s) => s.done).length;
  const overdue = isOverdue(task.due_date, !!done);

  return (
    <div
      className={cn(
        "rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition hover:border-brand-200 hover:shadow",
        className,
      )}
    >
      {tags.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1">
          {tags.map((t) => (
            <TagChip key={t.id} tag={t} />
          ))}
        </div>
      )}
      <p className={cn("text-sm font-medium leading-snug", done && "text-slate-400 line-through")}>{task.title}</p>

      <div className="mt-2 flex items-center gap-2.5 text-xs text-slate-500">
        <PriorityFlag priority={task.priority} />
        {task.due_date && (
          <span className={cn("flex items-center gap-1", overdue && "font-medium text-red-600")}>
            <CalendarDays size={12} /> {fmtDate(task.due_date)}
          </span>
        )}
        {task.subtasks.length > 0 && (
          <span className={cn("flex items-center gap-1", subDone === task.subtasks.length && "text-green-600")}>
            <CheckSquare size={12} /> {subDone}/{task.subtasks.length}
          </span>
        )}
        {task.comments.length > 0 && (
          <span className="flex items-center gap-1">
            <MessageSquare size={12} /> {task.comments.length}
          </span>
        )}
        {task.attachments.length > 0 && (
          <span className="flex items-center gap-1">
            <Paperclip size={12} /> {task.attachments.length}
          </span>
        )}
        <span className="ml-auto">
          <AvatarStack profiles={people} size={20} />
        </span>
      </div>
    </div>
  );
}
