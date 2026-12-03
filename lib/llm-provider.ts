import { GoogleGenAI, type Content, type FunctionDeclaration, type Part } from "@google/genai";
import type {
  AgentMessage,
  AgentToolDefinition,
  LLMCallResult,
  ToolCallRequest,
} from "./llm-types";

interface ExtendedAgentMessage extends AgentMessage {
  _geminiParts?: Part[];
}

function parseToolArgs(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === "object" && parsed !== null ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function toOpenAITools(tools: AgentToolDefinition[]) {
  return tools.map((t) => ({
    type: "function" as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
}

function toOpenAIMessages(messages: AgentMessage[]) {
  return messages.map((msg) => {
    if (msg.role === "assistant" && msg.tool_calls && msg.tool_calls.length > 0) {
      return {
        role: "assistant",
        content: msg.content || null,
        tool_calls: msg.tool_calls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.arguments),
          },
        })),
      };
    }
    if (msg.role === "tool") {
      return {
        role: "tool",
        tool_call_id: msg.tool_call_id || "tool_call",
        name: msg.name,
        content: msg.content,
      };
    }
    return {
      role: msg.role,
      content: msg.content,
    };
  });
}

async function callOpenRouter(
  messages: AgentMessage[],
  tools: AgentToolDefinition[]
): Promise<LLMCallResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || "openrouter/free",
        messages: toOpenAIMessages(messages),
        tools: toOpenAITools(tools),
        tool_choice: "auto",
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(
        `OpenRouter HTTP ${response.status}: ${data?.error?.message || JSON.stringify(data)}`
      );
    }

    const choiceMsg = data?.choices?.[0]?.message;
    if (!choiceMsg) {
      throw new Error("OpenRouter returned empty choices");
    }

    const rawToolCalls = Array.isArray(choiceMsg.tool_calls) ? choiceMsg.tool_calls : [];
    const toolCalls: ToolCallRequest[] = rawToolCalls.map(
      (tc: { id?: string; function?: { name?: string; arguments?: unknown } }, idx: number) => ({
        id: tc.id || `or_call_${Date.now()}_${idx}`,
        name: tc.function?.name || "",
        arguments: parseToolArgs(tc.function?.arguments),
      })
    );

    const content = typeof choiceMsg.content === "string" ? choiceMsg.content : "";
    if (!content && toolCalls.length === 0) {
      throw new Error("OpenRouter returned empty content and no tool calls");
    }

    return {
      content,
      toolCalls,
      provider: "openrouter",
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function callGemini(
  messages: ExtendedAgentMessage[],
  tools: AgentToolDefinition[]
): Promise<LLMCallResult & { _geminiParts?: Part[] }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const ai = new GoogleGenAI({ apiKey });

  const systemMessages = messages.filter((m) => m.role === "system").map((m) => m.content);
  const systemInstruction = systemMessages.join("\n\n");

  const contents: Content[] = [];
  for (const msg of messages) {
    if (msg.role === "system") continue;

    if (msg.role === "user") {
      contents.push({
        role: "user",
        parts: [{ text: msg.content }],
      });
    } else if (msg.role === "assistant") {
      if (msg._geminiParts && msg._geminiParts.length > 0) {
        contents.push({ role: "model", parts: msg._geminiParts });
      } else if (msg.tool_calls && msg.tool_calls.length > 0) {
        const parts: Part[] = [];
        if (msg.content) parts.push({ text: msg.content });
        for (const tc of msg.tool_calls) {
          parts.push({
            functionCall: {
              name: tc.name,
              args: tc.arguments,
            },
            thoughtSignature: "skip_thought_signature_validator",
          });
        }
        contents.push({ role: "model", parts });
      } else {
        contents.push({
          role: "model",
          parts: [{ text: msg.content }],
        });
      }
    } else if (msg.role === "tool") {
      let parsedResp: Record<string, unknown>;
      try {
        const parsed = JSON.parse(msg.content);
        parsedResp =
          typeof parsed === "object" && parsed !== null
            ? (parsed as Record<string, unknown>)
            : { output: parsed };
      } catch {
        parsedResp = { output: msg.content };
      }

      const fnPart: Part = {
        functionResponse: {
          name: msg.name || "tool",
          response: parsedResp,
        },
      };

      const last = contents[contents.length - 1];
      if (last && last.role === "user" && last.parts?.some((p) => "functionResponse" in p)) {
        last.parts.push(fnPart);
      } else {
        contents.push({ role: "user", parts: [fnPart] });
      }
    }
  }

  const functionDeclarations: FunctionDeclaration[] = tools.map((t) => ({
    name: t.name,
    description: t.description,
    parametersJsonSchema: t.parameters,
  }));

  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
    contents,
    config: {
      systemInstruction: systemInstruction || undefined,
      tools: [{ functionDeclarations }],
    },
  });

  const candidateParts = response.candidates?.[0]?.content?.parts || [];
  const functionCalls = response.functionCalls || [];
  const toolCalls: ToolCallRequest[] = functionCalls.map((fc, idx) => ({
    id: fc.id || `gem_call_${Date.now()}_${idx}`,
    name: fc.name || "",
    arguments: parseToolArgs(fc.args),
  }));

  const text = candidateParts
    .filter((p) => typeof p.text === "string" && !p.thought)
    .map((p) => p.text)
    .join("");
  if (!text && toolCalls.length === 0) {
    throw new Error("Gemini returned empty text and no tool calls");
  }

  return {
    content: text,
    toolCalls,
    provider: "gemini",
    _geminiParts: candidateParts.length > 0 ? candidateParts : undefined,
  };
}

async function callOllama(
  messages: AgentMessage[],
  tools: AgentToolDefinition[]
): Promise<LLMCallResult> {
  const baseUrl = (process.env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/+$/, "");
  const model = process.env.OLLAMA_MODEL || "llama3.2:latest";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: messages.map((m) => {
          if (m.role === "tool") {
            return { role: "tool", content: m.content };
          }
          if (m.role === "assistant" && m.tool_calls?.length) {
            return {
              role: "assistant",
              content: m.content || "",
              tool_calls: m.tool_calls.map((tc) => ({
                function: {
                  name: tc.name,
                  arguments: tc.arguments,
                },
              })),
            };
          }
          return { role: m.role, content: m.content };
        }),
        tools: toOpenAITools(tools),
        stream: false,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Ollama HTTP ${response.status}: ${errText}`);
    }

    const data = await response.json();
    const msg = data?.message;
    if (!msg) {
      throw new Error("Ollama returned empty message");
    }

    const rawToolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    const toolCalls: ToolCallRequest[] = rawToolCalls.map(
      (tc: { function?: { name?: string; arguments?: unknown } }, idx: number) => ({
        id: `ol_call_${Date.now()}_${idx}`,
        name: tc.function?.name || "",
        arguments: parseToolArgs(tc.function?.arguments),
      })
    );

    const content = typeof msg.content === "string" ? msg.content : "";
    if (!content && toolCalls.length === 0) {
      throw new Error("Ollama returned empty content and no tool calls");
    }

    return {
      content,
      toolCalls,
      provider: "ollama",
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Generates an agent response using resilient 3-tier failover:
 * OpenRouter -> Google Gemini -> Local Ollama.
 */
export async function generateWithFallback(
  messages: ExtendedAgentMessage[],
  tools: AgentToolDefinition[]
): Promise<LLMCallResult & { _geminiParts?: Part[] }> {
  const errors: string[] = [];

  try {
    return await callOpenRouter(messages, tools);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[LLM Fallback] OpenRouter failed, trying Gemini:", msg);
    errors.push(`OpenRouter: ${msg}`);
  }

  try {
    return await callGemini(messages, tools);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[LLM Fallback] Gemini failed, trying Ollama:", msg);
    errors.push(`Gemini: ${msg}`);
  }

  try {
    return await callOllama(messages, tools);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[LLM Fallback] All 3 providers failed. Ollama error:", msg);
    errors.push(`Ollama: ${msg}`);
  }

  throw new Error(`All LLM providers failed (${errors.join(" | ")})`);
}
