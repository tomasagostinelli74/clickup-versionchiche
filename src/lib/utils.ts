import { clsx, type ClassValue } from "clsx";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import type { Priority } from "./types";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export const PRIORITIES: { value: Priority; label: string; color: string }[] = [
  { value: "urgent", label: "Urgente", color: "#ef4444" },
  { value: "high", label: "Alta", color: "#f59e0b" },
  { value: "normal", label: "Normal", color: "#3b82f6" },
  { value: "low", label: "Baja", color: "#94a3b8" },
];

export const PRIORITY_ORDER: Record<Priority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

export function priorityMeta(p: Priority) {
  return PRIORITIES.find((x) => x.value === p)!;
}

export const COLORS = [
  "#7c3aed", "#db2777", "#ea580c", "#ca8a04", "#16a34a",
  "#0891b2", "#2563eb", "#dc2626", "#475569", "#9333ea",
];

/** Posición para insertar entre dos elementos ordenados por `position`. */
export function positionBetween(before?: number | null, after?: number | null) {
  if (before == null && after == null) return 1000;
  if (before == null) return after! - 1000;
  if (after == null) return before + 1000;
  return (before + after) / 2;
}

export function toDateKey(d: Date) {
  return format(d, "yyyy-MM-dd");
}

export function fmtDate(iso: string | null | undefined, pattern = "d MMM") {
  if (!iso) return "";
  return format(parseISO(iso), pattern, { locale: es });
}

export function isOverdue(due: string | null, done: boolean) {
  if (!due || done) return false;
  return due < toDateKey(new Date());
}

export function initials(name: string | null | undefined, email?: string) {
  const src = (name || email || "?").trim();
  const parts = src.split(/[\s._@-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function isFigmaUrl(url: string) {
  return /^https:\/\/([\w-]+\.)?figma\.com\/(file|design|proto|board|slides)\//.test(url);
}

export function figmaEmbedUrl(url: string) {
  return `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(url)}`;
}

export function formatBytes(n: number | null) {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
