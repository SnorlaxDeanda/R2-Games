export interface GameInfo {
  description?: string;
  developer?: string;
  posterKey?: string;
  posterUrl?: string;
  steamAppId?: number;
  title?: string;
}

export const GAME_METADATA_KEY = "_game-metadata.json";
export const GAME_POSTER_PREFIX = "_game-posters/";

const ARCHIVE_EXTENSIONS = new Set([
  "7z",
  "ciso",
  "cia",
  "cso",
  "chd",
  "exe",
  "gba",
  "gbc",
  "gb",
  "gcm",
  "gcz",
  "iso",
  "n64",
  "nds",
  "nes",
  "nsp",
  "pbp",
  "pkg",
  "rar",
  "rvz",
  "sfc",
  "smc",
  "v64",
  "wad",
  "wbfs",
  "wia",
  "xci",
  "xex",
  "z64",
  "zip",
]);

export function isLikelyGameFile(name: string): boolean {
  const base = basename(name);
  if (!base || base.startsWith(".") || base.startsWith("_")) return false;
  const extension = extensionOf(base);
  return extension ? ARCHIVE_EXTENSIONS.has(extension) : false;
}

export function cleanGameTitle(filename: string): string {
  let title = basename(filename);

  // Drop multi-part extensions like .tar.gz gradually, then normal ones.
  for (let pass = 0; pass < 3; pass += 1) {
    const extension = extensionOf(title);
    if (!extension || !ARCHIVE_EXTENSIONS.has(extension)) break;
    title = title.slice(0, -(extension.length + 1));
  }

  title = title
    .replace(/\[[^\]]*]/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/[-_.]?(?:v|ver|version)[-_.]?\d+(?:\.\d+)*/gi, " ")
    .replace(/\b(disc|disk|cd|dvd)[-_. ]*\d+\b/gi, " ")
    .replace(/\b(repack|proper|fixed|update|dlc|goty|remaster(?:ed)?|collection)\b/gi, " ")
    .replace(/[._]+/g, " ")
    .replace(/\s*[-–—]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return title || basename(filename);
}

export function parseGameMetadata(value: unknown): Map<string, GameInfo> {
  const map = new Map<string, GameInfo>();
  const source = unwrapGameMetadata(value);

  if (!source || Array.isArray(source) || typeof source !== "object") {
    return map;
  }

  for (const [key, metadata] of Object.entries(source)) {
    const info = parseGameInfo(metadata);
    if (key.trim() && info) {
      map.set(key, info);
    }
  }

  return map;
}

export function serializeGameMetadata(map: Map<string, GameInfo>): string {
  const games: Record<string, GameInfo> = {};
  for (const [key, info] of [...map.entries()].sort(([left], [right]) => left.localeCompare(right))) {
    games[key] = info;
  }
  return `${JSON.stringify({ games }, null, 2)}\n`;
}

export function findGameInfo(metadata: Map<string, GameInfo>, key: string, name: string): GameInfo | undefined {
  return metadata.get(key) ?? metadata.get(name);
}

export function parseGameInfo(value: unknown): GameInfo | null {
  if (!value || Array.isArray(value) || typeof value !== "object") {
    return null;
  }

  const raw = value as Record<string, unknown>;
  const info: GameInfo = {};

  if (typeof raw.developer === "string") info.developer = raw.developer;
  if (typeof raw.posterKey === "string") info.posterKey = raw.posterKey;
  if (typeof raw.posterUrl === "string") info.posterUrl = raw.posterUrl;
  if (typeof raw.description === "string") info.description = raw.description;
  if (typeof raw.title === "string") info.title = raw.title;
  if (typeof raw.steamAppId === "number" && Number.isFinite(raw.steamAppId)) {
    info.steamAppId = raw.steamAppId;
  }
  if (typeof raw.steamAppId === "string" && raw.steamAppId.trim()) {
    const parsed = Number(raw.steamAppId);
    if (Number.isFinite(parsed)) info.steamAppId = parsed;
  }

  // Accept the older book-style field names if someone copies metadata over.
  if (!info.posterKey && typeof raw.coverKey === "string") info.posterKey = raw.coverKey;
  if (!info.posterUrl && typeof raw.coverUrl === "string") info.posterUrl = raw.coverUrl;
  if (!info.developer && typeof raw.author === "string") info.developer = raw.author;

  return Object.keys(info).length > 0 ? info : null;
}

function unwrapGameMetadata(value: unknown): unknown {
  if (!value || Array.isArray(value) || typeof value !== "object") {
    return value;
  }

  const maybeWrapped = value as { games?: unknown; books?: unknown };
  return maybeWrapped.games ?? maybeWrapped.books ?? value;
}

function basename(key: string): string {
  return key.split("/").filter(Boolean).pop() || key;
}

function extensionOf(name: string): string | null {
  const index = name.lastIndexOf(".");
  if (index <= 0 || index === name.length - 1) return null;
  return name.slice(index + 1).toLowerCase();
}
