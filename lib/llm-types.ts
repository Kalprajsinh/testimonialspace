export interface ToolParameterProperty {
  type: "string" | "number" | "boolean" | "array" | "object";
  description: string;
  enum?: string[];
  items?: { type: string };
}

export interface AgentToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, ToolParameterProperty>;
    required?: string[];
  };
}

export interface ToolCallRequest {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AgentMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: ToolCallRequest[];
  tool_call_id?: string;
  name?: string;
}

export type LLMProviderName = "openrouter" | "gemini" | "ollama";

export interface LLMCallResult {
  content: string;
  toolCalls: ToolCallRequest[];
  provider: LLMProviderName;
}

export type EmbedLayout = "grid" | "autoscroll" | "topthree" | "slider";
export type EmbedTheme = "light" | "dark";

export interface LightweightTestimonial {
  name: string;
  email: string;
  star: number;
  text: string;
}

export type AgentArtifact =
  | {
      type: "collection_link";
      title: string;
      organizationName: string;
      collectionLink: string;
      embedPageLink: string;
    }
  | {
      type: "selected_testimonials";
      organizationName: string;
      selectedCount: number;
      testimonials: LightweightTestimonial[];
    }
  | {
      type: "embed_script";
      admin: string;
      organizationName: string;
      layout: EmbedLayout;
      theme: EmbedTheme;
      snippet: string;
      activeFavoritesCount: number;
      removeWatermark: boolean;
      plan: string;
      embedPageLink: string;
    }
  | {
      type: "analytics_summary";
      scope: string;
      avgRating: number;
      totalReviews: number;
      ratingDistribution: Array<{ star: number; percentage: string }>;
    }
  | {
      type: "confirmation_required";
      action: "delete_organization" | "delete_testimonial";
      title: string;
      description: string;
      confirmPrompt: string;
    }
  | {
      type: "upgrade_required";
      message: string;
    };

export interface ToolStepLog {
  tool: string;
  status: "done" | "error";
  summary: string;
}
