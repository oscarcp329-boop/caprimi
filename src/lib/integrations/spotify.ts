import "server-only";
import { authedFetch } from "./tokens";

interface SpotifyTrack {
  name: string;
  uri: string;
  artists: { name: string }[];
  album: { name: string; images?: { url: string }[] };
  external_urls?: { spotify?: string };
}

export async function nowPlaying(token: string) {
  const data = await authedFetch<{ is_playing: boolean; item?: SpotifyTrack; device?: { name: string } } | undefined>(
    token,
    "https://api.spotify.com/v1/me/player",
  );
  if (!data || !data.item) return { playing: false as const };
  return {
    playing: data.is_playing,
    track: data.item.name,
    artists: data.item.artists.map((a) => a.name).join(", "),
    album: data.item.album.name,
    image: data.item.album.images?.[0]?.url ?? null,
    url: data.item.external_urls?.spotify ?? null,
    device: data.device?.name ?? null,
  };
}

export async function searchTracks(token: string, query: string, limit = 5) {
  const data = await authedFetch<{ tracks: { items: SpotifyTrack[] } }>(
    token,
    `https://api.spotify.com/v1/search?${new URLSearchParams({ q: query, type: "track", limit: String(Math.min(limit, 10)) })}`,
  );
  return data.tracks.items.map((t) => ({
    name: t.name,
    artists: t.artists.map((a) => a.name).join(", "),
    uri: t.uri,
    url: t.external_urls?.spotify ?? null,
  }));
}

export async function controlPlayback(token: string, action: "play" | "pause" | "next" | "previous", uri?: string) {
  const base = "https://api.spotify.com/v1/me/player";
  if (action === "play") {
    await authedFetch(token, `${base}/play`, { method: "PUT", body: uri ? JSON.stringify({ uris: [uri] }) : undefined });
  } else if (action === "pause") {
    await authedFetch(token, `${base}/pause`, { method: "PUT" });
  } else {
    await authedFetch(token, `${base}/${action}`, { method: "POST" });
  }
  return { ok: true };
}

export async function spotifyProfileName(token: string) {
  const me = await authedFetch<{ display_name?: string; id: string }>(token, "https://api.spotify.com/v1/me");
  return me.display_name ?? me.id;
}
