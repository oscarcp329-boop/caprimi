import type { Metadata } from "next";
import { ChatView } from "@/components/chat/chat-view";
import { requireUser } from "@/lib/auth";
import { getChatDefaults } from "@/lib/preferences";

export const metadata: Metadata = { title: "Chat" };

export default async function NewChatPage({ searchParams }: PageProps<"/chat">) {
  const { user, supabase } = await requireUser();
  const sp = await searchParams;
  const [{ catalog, provider, model }, { data: projects }] = await Promise.all([
    getChatDefaults(supabase, user.id),
    supabase.from("projects").select("id, name, color").neq("status", "archived").order("name"),
  ]);
  const projectId = typeof sp.project === "string" && projects?.some((p) => p.id === sp.project) ? sp.project : null;
  return (
    <ChatView
      key={projectId ?? "general"}
      userId={user.id}
      conversationId={null}
      projectId={projectId}
      projects={projects ?? []}
      initialMessages={[]}
      catalog={catalog}
      defaultProvider={provider}
      defaultModel={model}
      actionStatuses={{}}
    />
  );
}
