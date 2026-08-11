import type { GameInfo } from "./game-metadata.ts";
import { cleanGameTitle } from "./game-metadata.ts";

interface SteamSearchItem {
  id?: number;
  name?: string;
  tiny_image?: string;
}

interface SteamSearchResponse {
  items?: SteamSearchItem[];
}

interface SteamAppDetailsData {
  name?: string;
  short_description?: string;
  header_image?: string;
  developers?: string[];
  publishers?: string[];
}

interface SteamAppDetailsResponse {
  [appId: string]: {
    success?: boolean;
    data?: SteamAppDetailsData;
  };
}

export async function lookupSteamGame(filename: string): Promise<GameInfo | null> {
  const query = cleanGameTitle(filename);
  if (!query) return null;

  const searchUrl = new URL("https://store.steampowered.com/api/storesearch/");
  searchUrl.searchParams.set("term", query);
  searchUrl.searchParams.set("l", "english");
  searchUrl.searchParams.set("cc", "US");

  const searchResponse = await fetch(searchUrl.toString(), {
    headers: {
      accept: "application/json",
      "user-agent": "r2-games/1.0",
    },
  });

  if (!searchResponse.ok) {
    throw new Error(`Steam search failed (${searchResponse.status})`);
  }

  const search = (await searchResponse.json()) as SteamSearchResponse;
  const match = pickBestSteamMatch(query, search.items ?? []);
  if (!match?.id) return null;

  const detailsUrl = new URL("https://store.steampowered.com/api/appdetails");
  detailsUrl.searchParams.set("appids", String(match.id));
  detailsUrl.searchParams.set("l", "english");

  const detailsResponse = await fetch(detailsUrl.toString(), {
    headers: {
      accept: "application/json",
      "user-agent": "r2-games/1.0",
    },
  });

  if (!detailsResponse.ok) {
    throw new Error(`Steam details failed (${detailsResponse.status})`);
  }

  const detailsPayload = (await detailsResponse.json()) as SteamAppDetailsResponse;
  const details = detailsPayload[String(match.id)];
  if (!details?.success || !details.data) {
    return {
      title: match.name || query,
      posterUrl: match.tiny_image,
      steamAppId: match.id,
    };
  }

  const data = details.data;
  const developer = data.developers?.[0] || data.publishers?.[0];
  const description = shortenDescription(data.short_description || "");

  return {
    title: data.name || match.name || query,
    developer,
    description: description || undefined,
    posterUrl: data.header_image || match.tiny_image,
    steamAppId: match.id,
  };
}

export function pickBestSteamMatch(query: string, items: SteamSearchItem[]): SteamSearchItem | null {
  if (items.length === 0) return null;

  const normalizedQuery = normalizeForMatch(query);
  let best = items[0];
  let bestScore = -1;

  for (const item of items) {
    if (!item.name) continue;
    const score = scoreSteamMatch(normalizedQuery, normalizeForMatch(item.name));
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }

  return bestScore >= 0 ? best : null;
}

export function shortenDescription(value: string, maxLength = 220): string {
  const cleaned = value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= maxLength) return cleaned;

  const truncated = cleaned.slice(0, maxLength - 1);
  const boundary = Math.max(truncated.lastIndexOf(". "), truncated.lastIndexOf(" "));
  const cut = boundary > maxLength * 0.6 ? truncated.slice(0, boundary + (truncated[boundary] === "." ? 1 : 0)) : truncated;
  return `${cut.trim()}…`;
}

function scoreSteamMatch(query: string, candidate: string): number {
  if (!candidate) return -1;
  if (candidate === query) return 100;
  if (candidate.startsWith(query) || query.startsWith(candidate)) return 80;
  if (candidate.includes(query) || query.includes(candidate)) return 60;

  const queryParts = new Set(query.split(" ").filter(Boolean));
  const candidateParts = candidate.split(" ").filter(Boolean);
  if (queryParts.size === 0) return 0;

  let overlap = 0;
  for (const part of candidateParts) {
    if (queryParts.has(part)) overlap += 1;
  }

  return Math.round((overlap / queryParts.size) * 40);
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
