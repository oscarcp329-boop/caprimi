import type { ModelOption } from "@/lib/ai/models";
import type { ProviderId } from "@/lib/types";

export interface ProviderCatalogClient {
  id: ProviderId;
  label: string;
  configured: boolean;
  models: ModelOption[];
}
