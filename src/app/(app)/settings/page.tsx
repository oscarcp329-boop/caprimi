import type { Metadata } from "next";
import { SettingsForm } from "@/components/settings-form";
import { PageHeader } from "@/components/ui/misc";
import { getCatalog } from "@/lib/ai/catalog";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const { user, supabase } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("display_name, default_provider, default_model").eq("id", user.id).single();
  return (
    <div>
      <PageHeader title="Ajustes" description="Perfil y preferencias del asistente." />
      <div className="mx-auto max-w-2xl p-6">
        <SettingsForm
          email={user.email ?? ""}
          initial={{
            display_name: profile?.display_name ?? "",
            default_provider: profile?.default_provider ?? "anthropic",
            default_model: profile?.default_model ?? "",
          }}
          catalog={getCatalog()}
        />
      </div>
    </div>
  );
}
