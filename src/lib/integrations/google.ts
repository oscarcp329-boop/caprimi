import "server-only";
import { authedFetch } from "./tokens";

// --- Google Calendar -------------------------------------------------------
interface GEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: { email: string }[];
}

export async function listCalendarEvents(token: string, opts: { timeMin?: string; timeMax?: string; maxResults?: number }) {
  const params = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    timeMin: opts.timeMin ?? new Date().toISOString(),
    maxResults: String(Math.min(opts.maxResults ?? 10, 50)),
  });
  if (opts.timeMax) params.set("timeMax", opts.timeMax);
  const data = await authedFetch<{ items?: GEvent[] }>(
    token,
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
  );
  return (data.items ?? []).map((e) => ({
    id: e.id,
    title: e.summary ?? "(sin título)",
    start: e.start?.dateTime ?? e.start?.date ?? null,
    end: e.end?.dateTime ?? e.end?.date ?? null,
    location: e.location ?? null,
    link: e.htmlLink ?? null,
  }));
}

export async function createCalendarEvent(
  token: string,
  ev: { summary: string; start: string; end: string; description?: string; location?: string; attendees?: string[]; timeZone?: string },
) {
  const isAllDay = /^\d{4}-\d{2}-\d{2}$/.test(ev.start);
  const body = {
    summary: ev.summary,
    description: ev.description,
    location: ev.location,
    start: isAllDay ? { date: ev.start } : { dateTime: ev.start, timeZone: ev.timeZone },
    end: isAllDay ? { date: ev.end } : { dateTime: ev.end, timeZone: ev.timeZone },
    attendees: ev.attendees?.map((email) => ({ email })),
  };
  const created = await authedFetch<GEvent>(token, "https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return { id: created.id, link: created.htmlLink };
}

// --- Gmail -----------------------------------------------------------------
interface GmailHeader {
  name: string;
  value: string;
}
interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

function header(headers: GmailHeader[] | undefined, name: string) {
  return headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

function extractPlain(part: GmailPart | undefined): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) return Buffer.from(part.body.data, "base64url").toString("utf8");
  for (const p of part.parts ?? []) {
    const t = extractPlain(p);
    if (t) return t;
  }
  return "";
}

export async function searchEmails(token: string, query: string, maxResults = 10) {
  const list = await authedFetch<{ messages?: { id: string }[] }>(
    token,
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${new URLSearchParams({ q: query, maxResults: String(Math.min(maxResults, 20)) })}`,
  );
  const ids = (list.messages ?? []).map((m) => m.id);
  const messages = await Promise.all(
    ids.map((id) =>
      authedFetch<{ id: string; snippet: string; payload: GmailPart & { headers?: GmailHeader[] } }>(
        token,
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`,
      ),
    ),
  );
  return messages.map((m) => ({
    id: m.id,
    from: header(m.payload.headers, "From"),
    to: header(m.payload.headers, "To"),
    subject: header(m.payload.headers, "Subject"),
    date: header(m.payload.headers, "Date"),
    snippet: m.snippet,
    body: extractPlain(m.payload).slice(0, 4000),
  }));
}

function encodeHeader(v: string) {
  // RFC 2047 para asuntos con caracteres no ASCII
  return /^[\x00-\x7F]*$/.test(v) ? v : `=?UTF-8?B?${Buffer.from(v, "utf8").toString("base64")}?=`;
}

export async function sendEmail(token: string, mail: { to: string; subject: string; body: string; cc?: string }) {
  const raw = [
    `To: ${mail.to}`,
    mail.cc ? `Cc: ${mail.cc}` : null,
    `Subject: ${encodeHeader(mail.subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    mail.body,
  ]
    .filter((l) => l !== null)
    .join("\r\n");
  const sent = await authedFetch<{ id: string }>(token, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    body: JSON.stringify({ raw: Buffer.from(raw, "utf8").toString("base64url") }),
  });
  return { id: sent.id };
}

// --- Google Drive ----------------------------------------------------------
interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export async function searchDrive(token: string, query: string, maxResults = 10) {
  const escaped = query.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const q = `trashed = false and (name contains '${escaped}' or fullText contains '${escaped}')`;
  const params = new URLSearchParams({
    q,
    pageSize: String(Math.min(maxResults, 25)),
    fields: "files(id,name,mimeType,modifiedTime,webViewLink)",
    orderBy: "modifiedTime desc",
  });
  const data = await authedFetch<{ files?: DriveFile[] }>(token, `https://www.googleapis.com/drive/v3/files?${params}`);
  return data.files ?? [];
}

const EXPORTABLE: Record<string, string> = {
  "application/vnd.google-apps.document": "text/plain",
  "application/vnd.google-apps.spreadsheet": "text/csv",
  "application/vnd.google-apps.presentation": "text/plain",
};

export async function readDriveFile(token: string, fileId: string) {
  const meta = await authedFetch<DriveFile>(
    token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,webViewLink`,
  );
  const exportMime = EXPORTABLE[meta.mimeType];
  let url: string;
  if (exportMime) {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=${encodeURIComponent(exportMime)}`;
  } else if (meta.mimeType.startsWith("text/") || meta.mimeType === "application/json") {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  } else {
    return { ...meta, content: null, note: "Tipo de archivo no legible como texto. Usa el enlace para abrirlo." };
  }
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) throw new Error(`Drive devolvió ${res.status}`);
  const content = (await res.text()).slice(0, 60_000);
  return { ...meta, content };
}

export async function googleAccountEmail(token: string) {
  const info = await authedFetch<{ email?: string }>(token, "https://openidconnect.googleapis.com/v1/userinfo");
  return info.email ?? null;
}
