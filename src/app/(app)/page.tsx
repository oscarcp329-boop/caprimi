import { CalendarDays, Music2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ApprovalCard } from "@/components/approval-card";
import { DashboardGrid } from "@/components/dashboard/dashboard-grid";
import { Greeting, LocalTime } from "@/components/local-time";
import { PRIORITY } from "@/components/projects/meta";
import { Badge } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { configStatus } from "@/lib/env";
import { listCalendarEvents } from "@/lib/integrations/google";
import { nowPlaying } from "@/lib/integrations/spotify";
import { getActiveIntegration } from "@/lib/integrations/tokens";
import type { Automation, Conversation, Memory, PendingAction, Project, Task } from "@/lib/types";
import { cn, formatDate, formatRelative } from "@/lib/utils";

export default async function DashboardPage() {
  const { user, supabase } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("display_name, dashboard_widgets").eq("id", user.id).single();
  const enabled: string[] = profile?.dashboard_widgets ?? ["tasks", "projects", "conversations"];
  const has = (k: string) => enabled.includes(k);
  const cfg = configStatus();

  const today = new Date().toISOString().slice(0, 10);
  const [tasks, projects, conversations, automations, memories, approvals] = await Promise.all([
    has("tasks")
      ? supabase.from("tasks").select("*, projects(name, color)").neq("status", "done").order("due_date", { ascending: true, nullsFirst: false }).limit(8)
      : null,
    has("projects") ? supabase.from("projects").select("*, tasks(status)").eq("status", "active").order("updated_at", { ascending: false }).limit(6) : null,
    has("conversations") ? supabase.from("conversations").select("id, title, updated_at").order("updated_at", { ascending: false }).limit(6) : null,
    has("automations") ? supabase.from("automations").select("*").order("next_run_at", { ascending: true, nullsFirst: false }).limit(5) : null,
    has("memory") ? supabase.from("memories").select("*", { count: "exact" }).order("updated_at", { ascending: false }).limit(4) : null,
    has("approvals") ? supabase.from("pending_actions").select("*").eq("status", "pending").order("created_at", { ascending: false }).limit(5) : null,
  ]);

  const widgets: Record<string, ReactNode> = {};

  if (approvals) {
    const rows = (approvals.data ?? []) as PendingAction[];
    widgets.approvals = rows.length ? (
      <div className="grid gap-2 md:grid-cols-2">
        {rows.map((a) => (
          <ApprovalCard key={a.id} actionId={a.id} summary={a.summary} />
        ))}
      </div>
    ) : (
      <Empty>No hay acciones pendientes. Cuando la IA proponga enviar un correo o crear un evento, aparecerá aquí.</Empty>
    );
  }

  if (tasks) {
    const rows = (tasks.data ?? []) as (Task & { projects: { name: string; color: string } | null })[];
    widgets.tasks = rows.length ? (
      <ul className="space-y-1">
        {rows.map((t) => (
          <li key={t.id}>
            <Link href={t.project_id ? `/projects/${t.project_id}` : "/projects"} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-hover">
              <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: t.projects?.color ?? "var(--fg-subtle)" }} />
              <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
              <Badge tone={PRIORITY[t.priority].tone}>{PRIORITY[t.priority].label}</Badge>
              {t.due_date && (
                <span className={cn("w-14 text-right text-xs", t.due_date < today ? "text-danger" : "text-subtle")}>{formatDate(t.due_date)}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    ) : (
      <Empty>Sin tareas pendientes. 🎉</Empty>
    );
  }

  if (projects) {
    const rows = (projects.data ?? []) as (Project & { tasks: { status: string }[] })[];
    widgets.projects = rows.length ? (
      <ul className="space-y-3">
        {rows.map((p) => {
          const total = p.tasks.length;
          const done = p.tasks.filter((t) => t.status === "done").length;
          const pct = total ? Math.round((done / total) * 100) : 0;
          return (
            <li key={p.id}>
              <Link href={`/projects/${p.id}`} className="block rounded-md px-2 py-1 hover:bg-hover">
                <div className="flex items-center gap-2 text-sm">
                  <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="text-xs text-subtle">
                    {done}/{total}
                  </span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-hover">
                  <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: p.color }} />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    ) : (
      <Empty>
        No hay proyectos activos. <Link href="/projects" className="text-accent">Crea uno</Link>.
      </Empty>
    );
  }

  if (conversations) {
    const rows = (conversations.data ?? []) as Conversation[];
    widgets.conversations = rows.length ? (
      <ul className="space-y-0.5">
        {rows.map((c) => (
          <li key={c.id}>
            <Link href={`/chat/${c.id}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-hover">
              <span className="flex-1 truncate">{c.title}</span>
              <span className="text-xs text-subtle">{formatRelative(c.updated_at)}</span>
            </Link>
          </li>
        ))}
      </ul>
    ) : (
      <Empty>
        Aún no hay conversaciones. <Link href="/chat" className="text-accent">Empieza una</Link>.
      </Empty>
    );
  }

  if (automations) {
    const rows = (automations.data ?? []) as Automation[];
    widgets.automations = rows.length ? (
      <ul className="space-y-1">
        {rows.map((a) => (
          <li key={a.id} className="flex items-center gap-2 px-2 py-1.5 text-sm">
            <span className={cn("h-1.5 w-1.5 rounded-full", a.enabled ? "bg-success" : "bg-subtle")} />
            <span className="flex-1 truncate">{a.name}</span>
            <span className="text-xs text-subtle">{a.enabled && a.next_run_at ? (
                <>
                  próx. <LocalTime value={a.next_run_at} options={{ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }} />
                </>
              ) : (
                "pausada"
              )}</span>
          </li>
        ))}
      </ul>
    ) : (
      <Empty>
        Sin automatizaciones. <Link href="/automations" className="text-accent">Programa una</Link>.
      </Empty>
    );
  }

  if (memories) {
    const rows = (memories.data ?? []) as Memory[];
    widgets.memory = (
      <div>
        <p className="text-2xl font-semibold tracking-tight">{memories.count ?? 0}</p>
        <p className="text-xs text-subtle">recuerdos guardados</p>
        <ul className="mt-3 space-y-1.5">
          {rows.map((m) => (
            <li key={m.id} className="truncate text-sm text-muted">
              · {m.content}
            </li>
          ))}
        </ul>
        <Link href="/memory" className="mt-3 inline-block text-xs text-accent">
          Gestionar memoria →
        </Link>
      </div>
    );
  }

  if (has("calendar")) widgets.calendar = await CalendarWidget(user.id, cfg.google && cfg.serviceRole && cfg.encryption);
  if (has("spotify")) widgets.spotify = await SpotifyWidget(user.id, cfg.spotify && cfg.serviceRole && cfg.encryption);


  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <DashboardGrid enabled={enabled} widgets={widgets} heading={<Greeting name={profile?.display_name} />} />
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-subtle">{children}</p>;
}

async function CalendarWidget(userId: string, configured: boolean) {
  if (!configured) return <Empty>Requiere configurar Google OAuth (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).</Empty>;
  try {
    const integ = await getActiveIntegration(userId, "google");
    const end = new Date(Date.now() + 7 * 86400_000).toISOString();
    const events = await listCalendarEvents(integ.accessToken, { timeMax: end, maxResults: 6 });
    if (!events.length) return <Empty>Sin eventos en los próximos 7 días.</Empty>;
    return (
      <ul className="space-y-2">
        {events.map((e) => (
          <li key={e.id} className="flex items-start gap-2.5">
            <CalendarDays size={14} className="mt-0.5 shrink-0 text-accent" />
            <div className="min-w-0">
              <a href={e.link ?? "#"} target="_blank" rel="noreferrer" className="block truncate text-sm hover:underline">
                {e.title}
              </a>
              <p className="text-xs text-subtle">
                {e.start ? (
                  /^\d{4}-\d{2}-\d{2}$/.test(e.start) ? (
                    `${formatDate(e.start, { weekday: "short", day: "numeric" })} · todo el día`
                  ) : (
                    <LocalTime value={e.start} options={{ weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }} />
                  )
                ) : null}
              </p>
            </div>
          </li>
        ))}
      </ul>
    );
  } catch (err) {
    return <IntegrationHint message={(err as Error).message} />;
  }
}

async function SpotifyWidget(userId: string, configured: boolean) {
  if (!configured) return <Empty>Requiere configurar Spotify OAuth (SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET).</Empty>;
  try {
    const integ = await getActiveIntegration(userId, "spotify");
    const np = await nowPlaying(integ.accessToken);
    if (!np.playing && !("track" in np)) return <Empty>No hay nada sonando ahora mismo.</Empty>;
    return (
      <div className="flex items-center gap-3">
        {"image" in np && np.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={np.image} alt="" className="h-14 w-14 rounded-lg object-cover" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-hover">
            <Music2 size={18} className="text-muted" />
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{"track" in np ? np.track : ""}</p>
          <p className="truncate text-xs text-muted">{"artists" in np ? np.artists : ""}</p>
          <p className="mt-0.5 text-[11px] text-subtle">{np.playing ? "Reproduciendo" : "En pausa"}</p>
        </div>
      </div>
    );
  } catch (err) {
    return <IntegrationHint message={(err as Error).message} />;
  }
}

function IntegrationHint({ message }: { message: string }) {
  return (
    <p className="text-sm text-subtle">
      {message}{" "}
      <Link href="/integrations" className="text-accent">
        Ir a Integraciones →
      </Link>
    </p>
  );
}
