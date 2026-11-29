import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatView } from "@/components/chat/chat-view";
import type { ApprovalStatus } from "@/components/approval-card";
import { getCatalog } from "@/lib/ai/catalog";
import { requireUser } from "@/lib/auth";
import { getChatDefaults } from "@/lib/preferences";
import type { Conversation, MessageRow } from "@/lib/types";

export async function generateMetadata({ params }: PageProps<"/chat/[id]">): Promise<Metadata> {
  const { supabase } = await requireUser();
  const { id } = await params;
  const { data } = await supabase.from("conversations").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Chat" };
}

export default async function ChatPage({ params }: PageProps<"/chat/[id]">) {
  const { user, supabase } = await requireUser();
  const { id } = await params;
  const { data: conv } = await supabase.from("conversations").select("*").eq("id", id).maybeSingle();
  if (!conv) notFound();
  const conversation = conv as Conversation;

  const [{ data: messages }, { data: projects }, { data: actions }, defaults] = await Promise.all([
    supabase.from("messages").select("*").eq("conversation_id", id).order("created_at"),
    supabase.from("projects").select("id, name, color").order("name"),
    supabase.from("pending_actions").select("id, status").eq("conversation_id", id),
    getChatDefaults(supabase, user.id),
  ]);

  // Mantener el modelo de la conversación si sigue disponible
  const catalog = getCatalog();
  const convProvider = catalog.find((c) => c.id === conversation.provider);
  const keepModel = convProvider?.configured && convProvider.models.some((m) => m.id === conversation.model);

  const statuses: Record<string, ApprovalStatus> = {};
  for (const a of actions ?? []) statuses[a.id] = a.status as ApprovalStatus;

  return (
    <ChatView
      key={id}
      userId={user.id}
      conversationId={id}
      projectId={conversation.project_id}
      projectName={projects?.find((p) => p.id === conversation.project_id)?.name ?? null}
      projects={projects ?? []}
      initialMessages={(messages ?? []) as MessageRow[]}
      catalog={defaults.catalog}
      defaultProvider={keepModel ? conversation.provider : defaults.provider}
      defaultModel={keepModel ? conversation.model : defaults.model}
      actionStatuses={statuses}
    />
  );
}
