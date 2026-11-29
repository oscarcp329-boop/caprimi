import { Sidebar } from "@/components/sidebar";
import { requireUser } from "@/lib/auth";
import type { Conversation, Project } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user, supabase } = await requireUser();
  const [{ data: profile }, { data: projects }, { data: conversations }, { count: pending }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).single(),
    supabase.from("projects").select("id, name, color, status").neq("status", "archived").order("updated_at", { ascending: false }).limit(12),
    supabase.from("conversations").select("id, title, project_id, updated_at").order("updated_at", { ascending: false }).limit(20),
    supabase.from("pending_actions").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);

  return (
    <div className="flex h-full min-h-0">
      <Sidebar
        user={{ email: user.email ?? "", name: profile?.display_name ?? user.email?.split("@")[0] ?? "" }}
        projects={(projects ?? []) as Pick<Project, "id" | "name" | "color" | "status">[]}
        conversations={(conversations ?? []) as Pick<Conversation, "id" | "title" | "project_id" | "updated_at">[]}
        pendingApprovals={pending ?? 0}
      />
      <main className="flex min-w-0 flex-1 flex-col overflow-y-auto pt-12 md:pt-0">{children}</main>
    </div>
  );
}
