import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cleanGameTitle,
  isLikelyGameFile,
  parseGameMetadata,
  serializeGameMetadata,
} from "../src/game-metadata.ts";
import { pickBestSteamMatch, shortenDescription } from "../src/steam.ts";

describe("cleanGameTitle", () => {
  it("strips archive extensions and release tags", () => {
    assert.equal(cleanGameTitle("Portal.2.iso"), "Portal 2");
    assert.equal(cleanGameTitle("Hades (USA) [!].zip"), "Hades");
    assert.equal(cleanGameTitle("Celeste-v1.4.0-repack.7z"), "Celeste");
  });

  it("keeps readable titles from dotted filenames", () => {
    assert.equal(cleanGameTitle("The.Witcher.3.Wild.Hunt.iso"), "The Witcher 3 Wild Hunt");
  });
});

describe("isLikelyGameFile", () => {
  it("recognizes common game archives", () => {
    assert.equal(isLikelyGameFile("Game.iso"), true);
    assert.equal(isLikelyGameFile("Game.zip"), true);
    assert.equal(isLikelyGameFile("notes.txt"), false);
    assert.equal(isLikelyGameFile("_game-metadata.json"), false);
  });
});

describe("game metadata json", () => {
  it("round-trips games metadata", () => {
    const parsed = parseGameMetadata({
      games: {
        "Portal.iso": {
          title: "Portal",
          developer: "Valve",
          description: "Puzzle game.",
          posterUrl: "https://example.com/portal.jpg",
          steamAppId: 400,
        },
      },
    });

    assert.equal(parsed.get("Portal.iso")?.title, "Portal");
    assert.equal(parsed.get("Portal.iso")?.steamAppId, 400);

    const serialized = serializeGameMetadata(parsed);
    assert.match(serialized, /"games"/);
    assert.match(serialized, /"Portal\.iso"/);
  });

  it("accepts legacy book-shaped fields", () => {
    const parsed = parseGameMetadata({
      books: {
        "Old.iso": {
          title: "Old Game",
          author: "Studio",
          coverUrl: "https://example.com/old.jpg",
          description: "Classic.",
        },
      },
    });

    assert.equal(parsed.get("Old.iso")?.developer, "Studio");
    assert.equal(parsed.get("Old.iso")?.posterUrl, "https://example.com/old.jpg");
  });
});

describe("steam helpers", () => {
  it("prefers exact title matches", () => {
    const match = pickBestSteamMatch("Portal 2", [
      { id: 1, name: "Portal" },
      { id: 2, name: "Portal 2" },
      { id: 3, name: "Portal Stories: Mel" },
    ]);
    assert.equal(match?.id, 2);
  });

  it("shortens long HTML descriptions", () => {
    const short = shortenDescription(
      "<p>One sentence about the game.</p><p>Another longer sentence that keeps going for a while and should eventually be truncated because it is far too long for a short card description in the explorer UI.</p>",
      80,
    );
    assert.ok(short.length <= 80);
    assert.equal(short.includes("<p>"), false);
  });
});
