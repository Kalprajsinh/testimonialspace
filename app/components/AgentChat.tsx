"use client";

import React, { useEffect, useRef, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Heart,
  Loader2,
  Send,
  Sparkles,
  Star,
  Trash2,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import type {
  AgentArtifact,
  EmbedLayout,
  EmbedTheme,
  LLMProviderName,
  ToolStepLog,
} from "@/lib/llm-types";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  steps?: ToolStepLog[];
  artifacts?: AgentArtifact[];
  provider?: LLMProviderName;
  isError?: boolean;
}

const STARTER_PROMPTS = [
  "Create an organization called NovaTech and give me a review link",
  "Filter my best 5 testimonials, auto-select them for embed, and give me the script",
  "Show my rating analytics and plan limits",
];

const EMBED_CDN_BASE = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://testimonialspace.vercel.app"
).replace(/\/+$/, "");

const LAYOUT_OPTIONS: Array<{ value: EmbedLayout; label: string }> = [
  { value: "grid", label: "Grid" },
  { value: "autoscroll", label: "Auto Scroll" },
  { value: "topthree", label: "Top Three" },
  { value: "slider", label: "Slider" },
];

function EmbedScriptCard({
  artifact,
  cardId,
  copiedId,
  onCopy,
}: {
  artifact: Extract<AgentArtifact, { type: "embed_script" }>;
  cardId: string;
  copiedId: string | null;
  onCopy: (text: string, id: string) => void;
}) {
  const [layout, setLayout] = useState<EmbedLayout>(artifact.layout);
  const [theme, setTheme] = useState<EmbedTheme>(artifact.theme);

  const liveSnippet = [
    `<div id="testimonial" admin="${artifact.admin}" organization="${artifact.organizationName}" theme="${theme}"></div>`,
    `<script src="${EMBED_CDN_BASE}/${layout}.js"></script>`,
    `<script src="https://cdn.tailwindcss.com"></script>`,
  ].join("\n");

  const isCopied = copiedId === cardId;

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400">
          <Code2 className="w-3.5 h-3.5" /> Website Embed Script
        </span>
        <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 truncate max-w-[140px]">
          {artifact.organizationName}
        </span>
      </div>

      {/* Quick Layout & Theme Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap gap-1">
          {LAYOUT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setLayout(opt.value)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium transition cursor-pointer ${layout === opt.value
                ? "bg-blue-600 text-white"
                : "bg-zinc-800 text-zinc-400 hover:text-white"
                }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="px-2 py-0.5 rounded text-[10px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 cursor-pointer"
        >
          Theme: {theme === "dark" ? "Dark" : "Light"}
        </button>
      </div>

      <pre className="text-[11px] font-mono text-emerald-300 bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 overflow-x-auto whitespace-pre-wrap break-all">
        {liveSnippet}
      </pre>

      <div className="flex items-center justify-between text-[11px] text-zinc-400">
        <span>
          Featured reviews: <strong className="text-white">{artifact.activeFavoritesCount}</strong>
        </span>
        <span className={artifact.removeWatermark ? "text-emerald-400" : "text-amber-400"}>
          {artifact.removeWatermark ? "Watermark: Removed" : "Watermark: On (Free)"}
        </span>
      </div>

      {artifact.activeFavoritesCount === 0 && (
        <p className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-800/50 rounded-lg px-2.5 py-1.5">
          No favorite testimonials selected yet—ask me to select your best reviews!
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => onCopy(liveSnippet, cardId)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition cursor-pointer"
        >
          {isCopied ? (
            <>
              <Check className="w-3.5 h-3.5" /> Copied Code
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" /> Copy Script
            </>
          )}
        </button>
        <Link
          href={`/embed/${encodeURIComponent(artifact.organizationName)}`}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs transition"
        >
          Open Embed Page <ExternalLink className="w-3 h-3" />
        </Link>
      </div>
    </div>
  );
}

export default function AgentChat() {
  const { isSignedIn, user } = useUser();
  const pathname = usePathname();

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hydratedStorageKey, setHydratedStorageKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [resolvedConfirmIds, setResolvedConfirmIds] = useState<Record<string, "confirmed" | "cancelled">>({});

  const scrollRef = useRef<HTMLDivElement>(null);

  const storageKey = user?.id ? `ts_agent_chat_${user.id}` : null;

  // Load persisted messages per Clerk user
  useEffect(() => {
    if (!storageKey || typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setMessages(parsed);
        }
      }
    } catch (err) {
      console.error("Failed to load chat history:", err);
    } finally {
      setHydratedStorageKey(storageKey);
    }
  }, [storageKey]);

  // Save chat history per user
  useEffect(() => {
    if (!storageKey || hydratedStorageKey !== storageKey || typeof window === "undefined") {
      return;
    }
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
    } catch (err) {
      console.error("Failed to save chat history:", err);
    }
  }, [messages, storageKey, hydratedStorageKey]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, isOpen]);

  // Hide assistant when user is not logged in or on public collection forms
  if (!isSignedIn || pathname?.startsWith("/collection-form")) {
    return null;
  }

  const clearHistory = () => {
    setMessages([]);
    setResolvedConfirmIds({});
    if (storageKey && typeof window !== "undefined") {
      window.localStorage.removeItem(storageKey);
    }
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInput("");
    setLoading(true);

    try {
      const response = await axios.post("/api/agent", {
        messages: nextMessages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        pathname,
      });

      const data = response.data;
      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: data.reply || "Done!",
        steps: data.steps || [],
        artifacts: data.artifacts || [],
        provider: data.provider,
      };

      setMessages((prev) => [...prev, assistantMsg]);

      if (data.mutated && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("ts-agent-mutated"));
      }
    } catch (err: unknown) {
      let errMsg = "Something went wrong talking to the assistant.";
      if (axios.isAxiosError(err) && err.response?.data?.error) {
        errMsg = err.response.data.error;
      } else if (err instanceof Error) {
        errMsg = err.message;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: "assistant",
          content: errMsg,
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <>
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          aria-label="Open TestimonialSpace AI Agent"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold shadow-xl border border-blue-400/30 transition-all hover:scale-105 cursor-pointer"
        >
          <Sparkles className="w-5 h-5" />
          <span className="text-sm">AI Agent</span>
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-4 right-4 z-50 w-[92vw] sm:w-[430px] h-[580px] max-h-[84vh] bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-white">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-zinc-950 border-b border-zinc-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
                <Bot className="w-4 h-4 text-blue-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">TestimonialSpace Agent</h3>
                <p className="text-[11px] text-zinc-400">
                  Signed in as {user?.firstName || user?.fullName || "Admin"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  onClick={clearHistory}
                  title="Clear chat"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={() => setIsOpen(false)}
                title="Close"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 ? (
              <div className="space-y-4 pt-2">
                <div className="bg-zinc-800/60 border border-zinc-800 rounded-xl p-3.5 text-sm text-zinc-300">
                  Hi! I can create &amp; edit organizations, generate review links, read &amp; curate
                  your best testimonials for embedding, analyze ratings, and manage your workspace.
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                    Try asking:
                  </p>
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => sendMessage(prompt)}
                      className="w-full text-left text-xs p-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700/80 border border-zinc-700/60 text-zinc-200 transition cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"
                    }`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${msg.role === "user"
                      ? "bg-blue-600 text-white"
                      : msg.isError
                        ? "bg-red-950/70 border border-red-800 text-red-200"
                        : "bg-zinc-800 text-zinc-100 border border-zinc-700/60"
                      }`}
                  >
                    {msg.content}
                  </div>

                  {/* Tool execution trace */}
                  {msg.steps && msg.steps.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[94%]">
                      {msg.steps.map((s, idx) => (
                        <span
                          key={`${msg.id}_step_${idx}`}
                          title={s.summary}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border max-w-full ${s.status === "done"
                              ? "bg-emerald-950/50 border-emerald-800/60 text-emerald-300"
                              : "bg-amber-950/50 border-amber-800/60 text-amber-300"
                            }`}
                        >
                          <Wrench className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{s.tool}: {s.summary}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Interactive Action Artifacts */}
                  {msg.artifacts && msg.artifacts.length > 0 && (
                    <div className="mt-2 space-y-2.5 w-full max-w-[95%]">
                      {msg.artifacts.map((artifact, idx) => {
                        const cardId = `${msg.id}_art_${idx}`;

                        if (artifact.type === "collection_link") {
                          const isCopied = copiedId === cardId;
                          return (
                            <div
                              key={cardId}
                              className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-blue-400">
                                  {artifact.title}
                                </span>
                                <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                                  {artifact.organizationName}
                                </span>
                              </div>
                              <div className="text-xs font-mono text-zinc-300 bg-zinc-900 border border-zinc-800 rounded-lg p-2 break-all">
                                {artifact.collectionLink}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <button
                                  onClick={() => handleCopy(artifact.collectionLink, cardId)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition cursor-pointer"
                                >
                                  {isCopied ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" /> Copied
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" /> Copy Link
                                    </>
                                  )}
                                </button>
                                <a
                                  href={artifact.collectionLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs transition"
                                >
                                  Open Form <ExternalLink className="w-3 h-3" />
                                </a>
                                <Link
                                  href={`/embed/${encodeURIComponent(artifact.organizationName)}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs transition"
                                >
                                  Embed Setup
                                </Link>
                              </div>
                            </div>
                          );
                        }

                        if (artifact.type === "selected_testimonials") {
                          return (
                            <div
                              key={cardId}
                              className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-pink-400">
                                  <Heart className="w-3.5 h-3.5 fill-pink-500 text-pink-500" />
                                  Auto-Selected for Embed ({artifact.selectedCount})
                                </span>
                                <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                                  {artifact.organizationName}
                                </span>
                              </div>
                              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                                {artifact.testimonials.map((t) => (
                                  <div
                                    key={t.email}
                                    className="bg-zinc-900 border border-zinc-800 rounded-lg p-2 text-xs space-y-1"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-medium text-zinc-100 truncate">
                                        {t.name}
                                      </span>
                                      <span className="inline-flex items-center gap-0.5 text-yellow-400 shrink-0">
                                        <Star className="w-3 h-3 fill-yellow-400" /> {t.star}
                                      </span>
                                    </div>
                                    <p className="text-zinc-400 line-clamp-2">&ldquo;{t.text}&rdquo;</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        }

                        if (artifact.type === "embed_script") {
                          return (
                            <EmbedScriptCard
                              key={cardId}
                              artifact={artifact}
                              cardId={cardId}
                              copiedId={copiedId}
                              onCopy={handleCopy}
                            />
                          );
                        }

                        if (artifact.type === "analytics_summary") {
                          return (
                            <div
                              key={cardId}
                              className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400">
                                  <BarChart3 className="w-3.5 h-3.5" /> Rating Analytics
                                </span>
                                <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                                  {artifact.scope}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-xs bg-zinc-900 rounded-lg p-2 border border-zinc-800">
                                <span>
                                  Avg Rating:{" "}
                                  <strong className="text-yellow-400">{artifact.avgRating} ★</strong>
                                </span>
                                <span>
                                  Total Reviews:{" "}
                                  <strong className="text-white">{artifact.totalReviews}</strong>
                                </span>
                              </div>
                              {artifact.ratingDistribution.length > 0 && (
                                <div className="space-y-1">
                                  {artifact.ratingDistribution.map((row) => (
                                    <div
                                      key={row.star}
                                      className="flex items-center gap-2 text-[11px] text-zinc-300"
                                    >
                                      <span className="w-6 shrink-0">{row.star}★</span>
                                      <div className="flex-1 h-2 bg-zinc-800 rounded-full overflow-hidden">
                                        <div
                                          className="h-full bg-yellow-400 rounded-full"
                                          style={{ width: `${Math.min(100, Number(row.percentage) || 0)}%` }}
                                        />
                                      </div>
                                      <span className="w-11 text-right text-zinc-400">
                                        {row.percentage}%
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        }

                        if (artifact.type === "confirmation_required") {
                          const resolvedState = resolvedConfirmIds[cardId];
                          return (
                            <div
                              key={cardId}
                              className="bg-red-950/40 border border-red-700/60 rounded-xl p-3 space-y-2.5"
                            >
                              <div className="flex items-center gap-2 text-xs font-semibold text-red-300">
                                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                                {artifact.title}
                              </div>
                              <p className="text-xs text-red-200/90">{artifact.description}</p>
                              {resolvedState ? (
                                <p className="text-[11px] font-medium text-zinc-400">
                                  {resolvedState === "confirmed" ? "Confirmed" : "Cancelled"}
                                </p>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={loading}
                                    onClick={() => {
                                      setResolvedConfirmIds((prev) => ({
                                        ...prev,
                                        [cardId]: "confirmed",
                                      }));
                                      sendMessage(artifact.confirmPrompt);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    disabled={loading}
                                    onClick={() => {
                                      setResolvedConfirmIds((prev) => ({
                                        ...prev,
                                        [cardId]: "cancelled",
                                      }));
                                      setMessages((prev) => [
                                        ...prev,
                                        {
                                          id: `cancel_${Date.now()}`,
                                          role: "assistant",
                                          content: "Action cancelled. Nothing was deleted.",
                                        },
                                      ]);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs transition cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        }

                        if (artifact.type === "upgrade_required") {
                          return (
                            <div
                              key={cardId}
                              className="bg-amber-950/40 border border-amber-700/50 rounded-xl p-3 space-y-2"
                            >
                              <p className="text-xs text-amber-200">{artifact.message}</p>
                              <Link
                                href="/settings"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
                              >
                                <Zap className="w-3.5 h-3.5" /> Upgrade Plan
                              </Link>
                            </div>
                          );
                        }

                        return null;
                      })}
                    </div>
                  )}

                  {msg.role === "assistant" && msg.provider && (
                    <span className="mt-1 text-[10px] text-zinc-500">via {msg.provider}</span>
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-zinc-400 bg-zinc-800/50 border border-zinc-800 rounded-xl px-3 py-2 w-fit">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                <span>Executing tasks...</span>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="p-3 bg-zinc-950 border-t border-zinc-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Create org, pick best 5, or check analytics..."
              disabled={loading}
              className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="p-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
