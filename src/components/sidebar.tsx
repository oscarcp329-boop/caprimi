"use client";
import {
  Bot,
  Brain,
  FolderKanban,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  Moon,
  Plug,
  Settings,
  Sun,
  Workflow,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import type { Conversation, Project } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

const NAV = [
  { href: "/", label: "Inicio", icon: LayoutDashboard },
  { href: "/chat", label: "Chat", icon: Bot },
  { href: "/projects", label: "Proyectos", icon: FolderKanban },
  { href: "/workspace", label: "Workspace", icon: FileText },
  { href: "/memory", label: "Memoria", icon: Brain },
  { href: "/automations", label: "Automatizaciones", icon: Workflow },
  { href: "/integrations", label: "Integraciones", icon: Plug },
];

interface Props {
  user: { email: string; name: string };
  projects: Pick<Project, "id" | "name" | "color" | "status">[];
  conversations: Pick<Conversation, "id" | "title" | "project_id" | "updated_at">[];
  pendingApprovals: number;
}

export function Sidebar({ user, projects, conversations, pendingApprovals }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "dark" as const);
  // Cierra el menú móvil al navegar (patrón "estado derivado" sin efectos)
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("capri-theme", next);
    } catch {}
    window.dispatchEvent(new Event("capri-theme"));
  };

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

  return (
    <>
      {/* Barra superior móvil */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-12 items-center gap-2 border-b border-border bg-bg/90 px-3 backdrop-blur md:hidden">
        <button onClick={() => setOpen(true)} className="rounded-md p-1.5 text-muted hover:bg-hover" aria-label="Abrir menú">
          <Menu size={18} />
        </button>
        <Logo size={20} />
        <span className="text-sm font-semibold">Capri</span>
      </div>
      {open && <div className="fixed inset-0 z-40 bg-black/50 md:hidden animate-fade-in" onClick={() => setOpen(false)} />}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-border bg-elev transition-transform duration-200 md:static md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-12 items-center justify-between px-3">
          <Link href="/" className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-hover">
            <Logo size={20} />
            <span className="text-sm font-semibold tracking-tight">Capri</span>
          </Link>
          <button onClick={() => setOpen(false)} className="rounded-md p-1 text-muted hover:bg-hover md:hidden" aria-label="Cerrar menú">
            <X size={16} />
          </button>
        </div>

        <div className="px-3 pb-2">
          <Link
            href="/chat"
            className="flex h-8 w-full items-center gap-2 rounded-lg border border-border bg-panel px-2.5 text-sm text-fg transition-colors hover:bg-hover"
          >
            <MessageSquarePlus size={15} className="text-accent" />
            Nueva conversación
          </Link>
        </div>

        <nav className="space-y-0.5 px-2">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors",
                isActive(href) ? "bg-active text-fg" : "text-muted hover:bg-hover hover:text-fg",
              )}
            >
              <Icon size={15} className={cn(isActive(href) ? "text-accent" : "text-subtle group-hover:text-muted")} />
              <span className="flex-1">{label}</span>
              {href === "/" && pendingApprovals > 0 && (
                <span className="rounded-full bg-warning/15 px-1.5 text-[10px] font-semibold text-warning" title="Acciones pendientes de aprobación">
                  {pendingApprovals}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {projects.length > 0 && (
            <Section title="Proyectos">
              {projects.map((p) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className={cn(
                    "flex h-7 items-center gap-2 rounded-md px-2.5 text-[13px] transition-colors",
                    pathname.startsWith(`/projects/${p.id}`) ? "bg-active text-fg" : "text-muted hover:bg-hover hover:text-fg",
                  )}
                >
                  <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: p.color }} />
                  <span className="truncate">{p.name}</span>
                </Link>
              ))}
            </Section>
          )}
          {conversations.length > 0 && (
            <Section title="Recientes">
              {conversations.map((c) => (
                <Link
                  key={c.id}
                  href={`/chat/${c.id}`}
                  className={cn(
                    "flex h-7 items-center rounded-md px-2.5 text-[13px] transition-colors",
                    pathname === `/chat/${c.id}` ? "bg-active text-fg" : "text-muted hover:bg-hover hover:text-fg",
                  )}
                >
                  <span className="truncate">{c.title}</span>
                </Link>
              ))}
            </Section>
          )}
        </div>

        <div className="border-t border-border p-2">
          <div className="flex items-center gap-2 rounded-md px-2 py-1.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold uppercase text-accent">
              {user.name.slice(0, 1) || "?"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{user.name}</p>
              <p className="truncate text-[11px] text-subtle">{user.email}</p>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-1 px-1">
            <Link href="/settings" className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-fg" title="Ajustes" aria-label="Ajustes">
              <Settings size={15} />
            </Link>
            <button onClick={toggleTheme} className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-fg" title="Cambiar tema" aria-label="Cambiar tema">
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <form action="/auth/signout" method="post" className="ml-auto">
              <button className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-fg" title="Cerrar sesión" aria-label="Cerrar sesión">
                <LogOut size={15} />
              </button>
            </form>
          </div>
        </div>
      </aside>
    </>
  );
}

function readTheme(): "dark" | "light" {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}
function subscribeTheme(cb: () => void) {
  window.addEventListener("capri-theme", cb);
  return () => window.removeEventListener("capri-theme", cb);
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <p className="mb-1 px-2.5 text-[11px] font-medium uppercase tracking-wider text-subtle">{title}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}
