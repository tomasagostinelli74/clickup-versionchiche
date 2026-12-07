export type Role = "admin" | "member" | "pending";
export type Priority = "urgent" | "high" | "normal" | "low";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  color: string;
  role: Role;
  created_at: string;
}

export interface Space {
  id: string;
  name: string;
  color: string;
  position: number;
}

export interface Project {
  id: string;
  space_id: string;
  name: string;
  description: string | null;
  color: string;
  position: number;
}

export interface Status {
  id: string;
  project_id: string;
  name: string;
  color: string;
  position: number;
  is_done: boolean;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
}

export interface Task {
  id: string;
  project_id: string;
  status_id: string;
  title: string;
  description: string | null;
  priority: Priority;
  start_date: string | null;
  due_date: string | null;
  position: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  task_assignees: { user_id: string }[];
  task_tags: { tag_id: string }[];
  subtasks: { id: string; done: boolean }[];
  attachments: { id: string }[];
  comments: { id: string }[];
}

export interface Subtask {
  id: string;
  task_id: string;
  title: string;
  done: boolean;
  position: number;
}

export interface Comment {
  id: string;
  task_id: string;
  user_id: string;
  body: string;
  created_at: string;
  edited_at: string | null;
}

export interface Attachment {
  id: string;
  task_id: string;
  kind: "file" | "figma" | "link";
  name: string;
  url: string | null;
  storage_path: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  created_by: string | null;
  created_at: string;
}

export interface Activity {
  id: number;
  task_id: string;
  user_id: string | null;
  action: string;
  details: Record<string, string | null>;
  created_at: string;
}

export const TASK_SELECT =
  "*, task_assignees(user_id), task_tags(tag_id), subtasks(id, done), attachments(id), comments(id)";
