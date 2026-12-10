// Server-only: reads the built archive at build/render time so archive pages are static and need no client fetch.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { joinArchive, type ArchiveItem, type ArchiveRecord } from "./data";

let cached: Promise<ArchiveItem[]> | null = null;

export function loadArchive(): Promise<ArchiveItem[]> {
  cached ??= readFile(join(process.cwd(), "public/data/archive.json"), "utf8").then((t) => joinArchive((JSON.parse(t) as { events: ArchiveRecord[] }).events));
  return cached;
}
