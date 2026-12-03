import { NextRequest, NextResponse } from "next/server";
import type { Part } from "@google/genai";
import { getVerifiedAgentUser } from "@/lib/agent-auth";
import { AGENT_TOOLS, executeAgentTool, type ToolExecutionState } from "@/lib/agent-tools";
import { generateWithFallback } from "@/lib/llm-provider";
import type { AgentMessage, LLMProviderName, ToolStepLog } from "@/lib/llm-types";

export const runtime = "nodejs";
export const maxDuration = 60;

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

interface ExtendedAgentMessage extends AgentMessage {
  _geminiParts?: Part[];
}

function extractActiveOrgFromPath(pathname?: string): string | null {
  if (!pathname) return null;
  const match = pathname.match(/^\/(?:organization|embed)\/([^/?#]+)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function buildSystemPrompt(admin: string, email: string, pathname?: string): string {
  const activeOrg = extractActiveOrgFromPath(pathname);
  return [
    "You are the TestimonialSpace AI Assistant. You perform real tasks in TestimonialSpace using the provided tools on behalf of the signed-in user.",
    `Signed-in Admin: "${admin}" (${email || "no email"})`,
    pathname ? `Current User Page: "${pathname}"` : "",
    activeOrg ? `Currently Viewed Organization: "${activeOrg}"` : "",
    "",
    "Plan Rules:",
    "- Free: max 1 organization, max 50 testimonials, watermark enabled.",
    "- Standard ($6/mo): max 3 organizations, unlimited testimonials, watermark removed.",
    "- Pro ($12/mo): unlimited organizations, unlimited testimonials, watermark removed.",
    "",
    "Guidelines:",
    "1. Action-first rule: NEVER ask the user which organization, layout, or theme to use before checking list_organizations or reading get_testimonials first. Take action immediately with sensible defaults (top 5 reviews, layout='grid', theme='light') unless specified otherwise.",
    "2. When asked to review or summarize testimonials, call get_testimonials right away (omit organizationName if not named—it automatically scans the user's organizations) and give a clear summary of positive themes, complaints, and overall sentiment.",
    "3. When creating an organization, if the user only provides a name, generate a friendly short title and prompt automatically and create it right away.",
    "4. When asked to pick/filter the best N testimonials (default 5) and generate an embed:",
    "   a) Call get_testimonials (with org name if known, or omitted to auto-discover).",
    "   b) Rank reviews by star rating AND helpfulness/specificity of text (or match any custom criteria).",
    "   c) Call select_testimonials_for_embed using the exact organizationName from get_testimonials and those customer emails (replaceExisting=true).",
    "   d) Call generate_embed_script immediately (default layout='grid', theme='light') so the user gets a copy-paste snippet right away.",
    "5. Always share exact links/snippets returned by tools—never invent URLs or emails.",
    "6. Safety gate for deletions: NEVER pass confirmed=true on delete_testimonial or delete_organization unless the user explicitly confirmed in a previous turn. Always call with confirmed=false first.",
    "7. If a tool returns PLAN_LIMIT_REACHED, clearly explain the limit and tell the user they can upgrade on Pricing or Settings.",
    "8. Keep replies concise, helpful, and action-oriented.",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function POST(req: NextRequest) {
  try {
    const user = await getVerifiedAgentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized. Please sign in first." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const rawMessages: IncomingMessage[] = Array.isArray(body?.messages) ? body.messages : [];
    const pathname: string | undefined =
      typeof body?.pathname === "string" ? body.pathname : undefined;

    const cleanHistory: ExtendedAgentMessage[] = rawMessages
      .filter(
        (m): m is IncomingMessage =>
          (m?.role === "user" || m?.role === "assistant") &&
          typeof m?.content === "string" &&
          m.content.trim().length > 0
      )
      .slice(-14)
      .map((m) => ({
        role: m.role,
        content: m.content.trim(),
      }));

    if (cleanHistory.length === 0) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const appOrigin = req.nextUrl.origin;
    const conversation: ExtendedAgentMessage[] = [
      { role: "system", content: buildSystemPrompt(user.admin, user.email, pathname) },
      ...cleanHistory,
    ];

    const state: ToolExecutionState = {
      artifacts: [],
      mutated: false,
    };
    const steps: ToolStepLog[] = [];
    let finalReply = "";
    let lastProvider: LLMProviderName = "openrouter";

    const MAX_TURNS = 6;
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const llmRes = await generateWithFallback(conversation, AGENT_TOOLS);
      lastProvider = llmRes.provider;

      if (llmRes.toolCalls.length === 0) {
        finalReply = llmRes.content;
        break;
      }

      conversation.push({
        role: "assistant",
        content: llmRes.content || "",
        tool_calls: llmRes.toolCalls,
        _geminiParts: llmRes._geminiParts,
      });

      for (const tc of llmRes.toolCalls) {
        const exec = await executeAgentTool(
          tc.name,
          tc.arguments || {},
          user,
          appOrigin,
          state
        );

        steps.push({
          tool: tc.name,
          status: exec.ok ? "done" : "error",
          summary: exec.summary,
        });

        conversation.push({
          role: "tool",
          tool_call_id: tc.id,
          name: tc.name,
          content: JSON.stringify(exec.result),
        });
      }
    }

    if (!finalReply) {
      finalReply =
        state.artifacts.length > 0
          ? "Done! Check the details below."
          : "I completed the requested steps.";
    }

    return NextResponse.json({
      reply: finalReply,
      provider: lastProvider,
      steps,
      artifacts: state.artifacts,
      mutated: state.mutated,
    });
  } catch (err: unknown) {
    console.error("[/api/agent] Error:", err);
    const message = err instanceof Error ? err.message : "Agent failed to process request";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
