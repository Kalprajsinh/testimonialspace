import axios from "axios";
import { BACKEND_URL } from "./config";
import type { AgentUserContext } from "./agent-auth";
import type {
  AgentArtifact,
  AgentToolDefinition,
  EmbedLayout,
  EmbedTheme,
} from "./llm-types";

const EMBED_CDN_BASE = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://testimonialspace.vercel.app"
).replace(/\/+$/, "");

const PLAN_LIMITS_MAP: Record<
  string,
  { maxOrganizations: number | null; maxTestimonials: number | null; removeWatermark: boolean }
> = {
  Free: { maxOrganizations: 1, maxTestimonials: 50, removeWatermark: false },
  standard: { maxOrganizations: 3, maxTestimonials: null, removeWatermark: true },
  pro: { maxOrganizations: null, maxTestimonials: null, removeWatermark: true },
};

export const AGENT_TOOLS: AgentToolDefinition[] = [
  {
    name: "get_dashboard_summary",
    description:
      "Fetch the logged-in user's current subscription plan (Free, standard, or pro), organization/testimonial quotas, total counts, average rating, and organization list.",
    parameters: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "list_organizations",
    description:
      "List all testimonial organizations owned by the signed-in user along with their titles, prompts, and review collection links.",
    parameters: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "create_organization",
    description:
      "Create a new testimonial organization in MongoDB for the signed-in user, enforcing Free/Standard/Pro plan limits, and return the shareable review collection link.",
    parameters: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Short name of the organization/space (e.g., NovaTech, Acme Corp).",
        },
        title: {
          type: "string",
          description: "Optional heading shown on the customer review form.",
        },
        message: {
          type: "string",
          description: "Optional welcome prompt shown on the customer review form.",
        },
      },
      required: ["name"],
    },
  },
  {
    name: "update_organization",
    description:
      "Update the collection form title or welcome message of an existing organization owned by the signed-in user.",
    parameters: {
      type: "object",
      properties: {
        organizationName: {
          type: "string",
          description: "Exact name of the organization to update.",
        },
        title: {
          type: "string",
          description: "New heading shown on the customer review form.",
        },
        message: {
          type: "string",
          description: "New welcome prompt shown on the customer review form.",
        },
      },
      required: ["organizationName"],
    },
  },
  {
    name: "get_collection_link",
    description:
      "Get the customer review collection link for an organization owned by the signed-in user.",
    parameters: {
      type: "object",
      properties: {
        organizationName: {
          type: "string",
          description: "Optional organization name; defaults to your active/only organization if omitted.",
        },
      },
      required: [],
    },
  },
  {
    name: "get_testimonials",
    description:
      "Read customer testimonials so you can summarize sentiment or evaluate star ratings and review text. If organizationName is omitted, automatically reads testimonials across the user's organizations.",
    parameters: {
      type: "object",
      properties: {
        organizationName: {
          type: "string",
          description: "Optional organization name; omit to read across your organizations automatically.",
        },
        minStars: {
          type: "number",
          description: "Optional minimum star rating filter (1 to 5).",
        },
        searchQuery: {
          type: "string",
          description: "Optional keyword filter across review text or customer name.",
        },
        onlyFavorites: {
          type: "boolean",
          description: "If true, return only testimonials currently selected for embed.",
        },
      },
      required: [],
    },
  },
  {
    name: "select_testimonials_for_embed",
    description:
      "Mark specific testimonials (by their customer emails) as favorites so they appear in the public website embed widget.",
    parameters: {
      type: "object",
      properties: {
        organizationName: {
          type: "string",
          description: "Name of the organization to update embed selection for.",
        },
        selectedEmails: {
          type: "array",
          items: { type: "string" },
          description: "List of customer email addresses of the testimonials to feature in the embed.",
        },
        replaceExisting: {
          type: "boolean",
          description:
            "If true (default), un-favorite other testimonials in this org so only selectedEmails are embedded.",
        },
      },
      required: ["organizationName", "selectedEmails"],
    },
  },
  {
    name: "generate_embed_script",
    description:
      "Generate the ready-to-paste HTML & JavaScript embed snippet for an organization's website, respecting layout, theme, and subscription watermark rules.",
    parameters: {
      type: "object",
      properties: {
        organizationName: {
          type: "string",
          description: "Organization name (optional if user has only one organization).",
        },
        layout: {
          type: "string",
          enum: ["grid", "autoscroll", "topthree", "slider"],
          description: "Embed layout style: grid (default), autoscroll, topthree, or slider.",
        },
        theme: {
          type: "string",
          enum: ["light", "dark"],
          description: "Embed color theme: light (default) or dark.",
        },
      },
      required: [],
    },
  },
  {
    name: "get_analytics",
    description:
      "Get star rating distribution, average rating, and total review count across all organizations or for a specific organization.",
    parameters: {
      type: "object",
      properties: {
        organizationName: {
          type: "string",
          description: "Optional organization name; omit for account-wide analytics.",
        },
      },
      required: [],
    },
  },
  {
    name: "delete_testimonial",
    description:
      "Delete a specific customer testimonial from an organization. ALWAYS call first with confirmed=false to request user confirmation before calling with confirmed=true.",
    parameters: {
      type: "object",
      properties: {
        organizationName: {
          type: "string",
          description: "Organization containing the testimonial.",
        },
        email: {
          type: "string",
          description: "Customer email identifying the testimonial to delete.",
        },
        confirmed: {
          type: "boolean",
          description: "Set false first to ask confirmation; set true only after user explicitly confirms.",
        },
      },
      required: ["organizationName", "email"],
    },
  },
  {
    name: "delete_organization",
    description:
      "Permanently delete an organization and all its testimonials. ALWAYS call first with confirmed=false to request user confirmation before calling with confirmed=true.",
    parameters: {
      type: "object",
      properties: {
        organizationName: {
          type: "string",
          description: "Name of the organization to delete.",
        },
        confirmed: {
          type: "boolean",
          description: "Set false first to ask confirmation; set true only after user explicitly confirms.",
        },
      },
      required: ["organizationName"],
    },
  },
];

export const V1_TOOLS = AGENT_TOOLS;

export interface ToolExecutionState {
  artifacts: AgentArtifact[];
  mutated: boolean;
}

export function buildCollectionLink(origin: string, admin: string, orgName: string): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  return `${cleanOrigin}/collection-form/${encodeURIComponent(admin)}/${encodeURIComponent(orgName)}`;
}

export function buildEmbedPageLink(origin: string, orgName: string): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  return `${cleanOrigin}/embed/${encodeURIComponent(orgName)}`;
}

export function buildEmbedSnippet(
  admin: string,
  organizationName: string,
  layout: EmbedLayout,
  theme: EmbedTheme
): string {
  return [
    `<div id="testimonial" admin="${admin}" organization="${organizationName}" theme="${theme}"></div>`,
    `<script src="${EMBED_CDN_BASE}/${layout}.js"></script>`,
    `<script src="https://cdn.tailwindcss.com"></script>`,
  ].join("\n");
}

function normalizeLayout(raw: unknown): EmbedLayout {
  if (raw === "autoscroll" || raw === "topthree" || raw === "slider" || raw === "grid") {
    return raw;
  }
  return "grid";
}

function normalizeTheme(raw: unknown): EmbedTheme {
  return raw === "dark" ? "dark" : "light";
}

function sanitizeErrorText(raw: unknown): string {
  if (typeof raw !== "string") return "Request failed";
  if (raw.includes("<!DOCTYPE") || raw.includes("<html")) {
    const preMatch = raw.match(/<pre>([\s\S]*?)<\/pre>/i);
    return preMatch ? preMatch[1].trim() : "Endpoint returned an HTML error page";
  }
  return raw;
}

interface OrgSummary {
  _id?: string;
  name: string;
  title?: string;
  message?: string;
  createdAt?: string;
}

interface AgentSummaryPayload {
  plan: string;
  limits: {
    maxOrganizations: number | null;
    maxTestimonials: number | null;
    removeWatermark: boolean;
  };
  organizationCount: number;
  totalTestimonials: number;
  avgRating: number;
  organizations: OrgSummary[];
}

/**
 * Fetches dashboard summary from `/api/agent-summary`, seamlessly falling back
 * to legacy Express endpoints if the deployed backend hasn't been updated yet.
 */
async function fetchSummaryWithFallback(user: AgentUserContext): Promise<AgentSummaryPayload> {
  try {
    const res = await axios.get(`${BACKEND_URL}/api/agent-summary`, {
      params: { admin: user.admin, email: user.email, userId: user.userId },
      timeout: 12000,
    });
    return res.data;
  } catch (err: unknown) {
    const is404 = axios.isAxiosError(err) && err.response?.status === 404;
    if (!is404) throw err;

    // Fallback using pre-existing backend endpoints
    const [orgsRes, countRes, avgRes, subRes] = await Promise.all([
      axios.get(`${BACKEND_URL}/api/admin-organization`, {
        params: { admin: user.admin },
        timeout: 12000,
      }),
      axios
        .get(`${BACKEND_URL}/api/admin-Testimonials`, {
          params: { admin: user.admin },
          timeout: 12000,
        })
        .catch(() => ({ data: 0 })),
      axios
        .get(`${BACKEND_URL}/api/avgrating`, {
          params: { admin: user.admin },
          timeout: 12000,
        })
        .catch(() => ({ data: 0 })),
      user.email
        ? axios
            .post(
              `${BACKEND_URL}/api/check-subscription`,
              { userId: user.userId, fullname: user.fullname, email: user.email },
              { timeout: 12000 }
            )
            .catch(() => ({ data: { plan: "Free" } }))
        : Promise.resolve({ data: { plan: "Free" } }),
    ]);

    const organizations: OrgSummary[] = Array.isArray(orgsRes.data)
      ? orgsRes.data.map((o: OrgSummary) => ({
          _id: o._id,
          name: o.name,
          title: o.title,
          message: o.message,
          createdAt: o.createdAt,
        }))
      : [];

    const plan = subRes.data?.plan || "Free";
    const limits = PLAN_LIMITS_MAP[plan] || PLAN_LIMITS_MAP.Free;
    const totalTestimonials = Number(countRes.data) || 0;
    const avgRaw = Number(avgRes.data);
    const avgRating = Number.isFinite(avgRaw) ? Number(avgRaw.toFixed(2)) : 0;

    return {
      plan,
      limits,
      organizationCount: organizations.length,
      totalTestimonials,
      avgRating,
      organizations,
    };
  }
}

/**
 * Resolves exact-cased organization name for the user (supports case-insensitive matches
 * and auto-selecting the only organization when inputName is omitted).
 */
async function resolveOrganization(
  user: AgentUserContext,
  inputName?: string
): Promise<{ org: OrgSummary | null; allOrgs: OrgSummary[] }> {
  const res = await axios.get(`${BACKEND_URL}/api/admin-organization`, {
    params: { admin: user.admin },
    timeout: 12000,
  });
  const allOrgs: OrgSummary[] = Array.isArray(res.data) ? res.data : [];

  if (!inputName || !inputName.trim()) {
    return {
      org: allOrgs.length === 1 ? allOrgs[0] : allOrgs[0] || null,
      allOrgs,
    };
  }

  const target = inputName.trim().toLowerCase();
  const exactOrCaseMatch =
    allOrgs.find((o) => o.name === inputName.trim()) ||
    allOrgs.find((o) => o.name.toLowerCase() === target) ||
    null;

  return { org: exactOrCaseMatch, allOrgs };
}

/**
 * Executes a single named agent tool on behalf of the verified Clerk user.
 */
export async function executeAgentTool(
  toolName: string,
  rawArgs: Record<string, unknown>,
  user: AgentUserContext,
  appOrigin: string,
  state: ToolExecutionState
): Promise<{ result: unknown; ok: boolean; summary: string }> {
  try {
    switch (toolName) {
      case "get_dashboard_summary": {
        const data = await fetchSummaryWithFallback(user);
        const orgsWithLinks = data.organizations.map((org) => ({
          name: org.name,
          title: org.title,
          message: org.message,
          createdAt: org.createdAt,
          collectionLink: buildCollectionLink(appOrigin, user.admin, org.name),
        }));
        return {
          ok: true,
          summary: `Plan: ${data.plan} (${data.organizationCount} orgs, ${data.totalTestimonials} reviews)`,
          result: { ...data, organizations: orgsWithLinks },
        };
      }

      case "list_organizations": {
        const data = await fetchSummaryWithFallback(user);
        const orgs = data.organizations.map((org) => ({
          name: org.name,
          title: org.title,
          message: org.message,
          createdAt: org.createdAt,
          collectionLink: buildCollectionLink(appOrigin, user.admin, org.name),
          embedPageLink: buildEmbedPageLink(appOrigin, org.name),
        }));
        return {
          ok: true,
          summary: `Found ${orgs.length} organization(s)`,
          result: { plan: data.plan, limits: data.limits, organizations: orgs },
        };
      }

      case "create_organization": {
        const orgName = typeof rawArgs.name === "string" ? rawArgs.name.trim() : "";
        if (!orgName) {
          return {
            ok: false,
            summary: "Missing organization name",
            result: { success: false, error: "Organization name is required." },
          };
        }

        const title =
          typeof rawArgs.title === "string" && rawArgs.title.trim()
            ? rawArgs.title.trim()
            : `Share your experience with ${orgName}`;
        const message =
          typeof rawArgs.message === "string" && rawArgs.message.trim()
            ? rawArgs.message.trim()
            : `We would love to hear your honest feedback about ${orgName}!`;

        try {
          await axios.post(
            `${BACKEND_URL}/api/organization`,
            {
              admin: user.admin,
              email: user.email,
              userId: user.userId,
              name: orgName,
              logo: "",
              title,
              message,
            },
            { timeout: 12000 }
          );

          const collectionLink = buildCollectionLink(appOrigin, user.admin, orgName);
          const embedPageLink = buildEmbedPageLink(appOrigin, orgName);

          state.mutated = true;
          state.artifacts.push({
            type: "collection_link",
            title: "Organization Created",
            organizationName: orgName,
            collectionLink,
            embedPageLink,
          });

          return {
            ok: true,
            summary: `Created '${orgName}'`,
            result: {
              success: true,
              organizationName: orgName,
              title,
              message,
              collectionLink,
              embedPageLink,
            },
          };
        } catch (err: unknown) {
          if (axios.isAxiosError(err) && err.response) {
            const status = err.response.status;
            const errMsg = sanitizeErrorText(
              err.response.data?.error ||
                (typeof err.response.data === "string"
                  ? err.response.data
                  : "Failed to create organization")
            );

            if (status === 403) {
              state.artifacts.push({
                type: "upgrade_required",
                message: errMsg,
              });
              return {
                ok: false,
                summary: "Plan quota limit reached",
                result: { success: false, code: "PLAN_LIMIT_REACHED", error: errMsg },
              };
            }

            if (status === 400 && errMsg.toLowerCase().includes("already exists")) {
              const collectionLink = buildCollectionLink(appOrigin, user.admin, orgName);
              const embedPageLink = buildEmbedPageLink(appOrigin, orgName);
              state.artifacts.push({
                type: "collection_link",
                title: "Existing Review Link",
                organizationName: orgName,
                collectionLink,
                embedPageLink,
              });
              return {
                ok: false,
                summary: `'${orgName}' already exists`,
                result: {
                  success: false,
                  code: "ALREADY_EXISTS",
                  error: errMsg,
                  collectionLink,
                  embedPageLink,
                },
              };
            }

            return {
              ok: false,
              summary: errMsg,
              result: { success: false, error: errMsg },
            };
          }
          throw err;
        }
      }

      case "update_organization": {
        const rawOrgName =
          typeof rawArgs.organizationName === "string" ? rawArgs.organizationName.trim() : "";
        const title = typeof rawArgs.title === "string" ? rawArgs.title.trim() : undefined;
        const message = typeof rawArgs.message === "string" ? rawArgs.message.trim() : undefined;

        const { org } = await resolveOrganization(user, rawOrgName);
        if (!org) {
          return {
            ok: false,
            summary: `'${rawOrgName}' not found`,
            result: { success: false, error: `Organization '${rawOrgName}' not found.` },
          };
        }
        if (!title && !message) {
          return {
            ok: false,
            summary: "Nothing to update",
            result: { success: false, error: "Provide at least title or message to update." },
          };
        }

        const res = await axios.patch(
          `${BACKEND_URL}/api/organization`,
          {
            admin: user.admin,
            name: org.name,
            ...(title ? { title } : {}),
            ...(message ? { message } : {}),
          },
          { timeout: 12000 }
        );

        const actualName = res.data?.name || org.name;
        const collectionLink = buildCollectionLink(appOrigin, user.admin, actualName);
        const embedPageLink = buildEmbedPageLink(appOrigin, actualName);

        state.mutated = true;
        state.artifacts.push({
          type: "collection_link",
          title: "Organization Updated",
          organizationName: actualName,
          collectionLink,
          embedPageLink,
        });

        return {
          ok: true,
          summary: `Updated '${actualName}'`,
          result: {
            success: true,
            organizationName: actualName,
            title: res.data?.title,
            message: res.data?.message,
            collectionLink,
          },
        };
      }

      case "get_collection_link": {
        const rawOrgName =
          typeof rawArgs.organizationName === "string" ? rawArgs.organizationName.trim() : "";
        const { org, allOrgs } = await resolveOrganization(user, rawOrgName);

        if (!org) {
          return {
            ok: false,
            summary: rawOrgName ? `'${rawOrgName}' not found` : "No organizations found",
            result: {
              success: false,
              error: rawOrgName
                ? `Organization '${rawOrgName}' was not found. Available: ${allOrgs.map((o) => o.name).join(", ") || "none"}.`
                : "You have no organizations yet. Ask me to create one!",
            },
          };
        }

        const collectionLink = buildCollectionLink(appOrigin, user.admin, org.name);
        const embedPageLink = buildEmbedPageLink(appOrigin, org.name);

        state.artifacts.push({
          type: "collection_link",
          title: "Review Collection Link",
          organizationName: org.name,
          collectionLink,
          embedPageLink,
        });

        return {
          ok: true,
          summary: `Found link for '${org.name}'`,
          result: {
            success: true,
            organizationName: org.name,
            title: org.title,
            collectionLink,
            embedPageLink,
          },
        };
      }

      case "get_testimonials": {
        const rawOrgName =
          typeof rawArgs.organizationName === "string" ? rawArgs.organizationName.trim() : "";

        const minStars = typeof rawArgs.minStars === "number" ? rawArgs.minStars : 0;
        const onlyFavorites = rawArgs.onlyFavorites === true;
        const searchQuery =
          typeof rawArgs.searchQuery === "string" ? rawArgs.searchQuery.trim().toLowerCase() : "";

        const orgListRes = await axios.get(`${BACKEND_URL}/api/admin-organization`, {
          params: { admin: user.admin },
          timeout: 12000,
        });
        const allOrgs: OrgSummary[] = Array.isArray(orgListRes.data) ? orgListRes.data : [];

        if (allOrgs.length === 0) {
          return {
            ok: false,
            summary: "No organizations found",
            result: {
              success: false,
              error: "You have not created any organizations yet.",
            },
          };
        }

        let targetOrgs = allOrgs;
        if (rawOrgName) {
          const matched = allOrgs.find(
            (o) => o.name.toLowerCase() === rawOrgName.toLowerCase()
          );
          if (!matched) {
            return {
              ok: false,
              summary: `'${rawOrgName}' not found`,
              result: {
                success: false,
                error: `Organization '${rawOrgName}' not found. Your organizations: ${allOrgs.map((o) => o.name).join(", ")}`,
              },
            };
          }
          targetOrgs = [matched];
        }

        const perOrgReviews = await Promise.all(
          targetOrgs.map(async (org) => {
            const reviewsRes = await axios.get(`${BACKEND_URL}/api/alluser`, {
              params: { admin: user.admin, organizationName: org.name },
              timeout: 12000,
            });
            const items: Array<{
              name: string;
              email: string;
              star: number;
              text: string;
              favorite?: boolean;
              createdAt?: string;
            }> = Array.isArray(reviewsRes.data) ? reviewsRes.data : [];
            return items.map((r) => ({
              organizationName: org.name,
              name: r.name,
              email: r.email,
              star: r.star || 0,
              text: typeof r.text === "string" ? r.text.slice(0, 1000) : "",
              favorite: Boolean(r.favorite),
              createdAt: r.createdAt,
            }));
          })
        );

        const allCombined = perOrgReviews.flat();
        const filtered = allCombined.filter((r) => {
          if (minStars > 0 && r.star < minStars) return false;
          if (onlyFavorites && !r.favorite) return false;
          if (
            searchQuery &&
            !r.text.toLowerCase().includes(searchQuery) &&
            !r.name.toLowerCase().includes(searchQuery)
          ) {
            return false;
          }
          return true;
        });

        const scopeLabel =
          targetOrgs.length === 1 ? targetOrgs[0].name : targetOrgs.map((o) => o.name).join(", ");

        return {
          ok: true,
          summary: `Read ${filtered.length} review(s) from ${scopeLabel}`,
          result: {
            success: true,
            organizationsScanned: targetOrgs.map((o) => o.name),
            totalCount: allCombined.length,
            matchingCount: filtered.length,
            testimonials: filtered,
          },
        };
      }

      case "select_testimonials_for_embed": {
        const rawOrgName =
          typeof rawArgs.organizationName === "string" ? rawArgs.organizationName.trim() : "";
        const rawEmails = Array.isArray(rawArgs.selectedEmails) ? rawArgs.selectedEmails : [];
        const selectedEmails = rawEmails
          .filter((e): e is string => typeof e === "string" && e.trim().length > 0)
          .map((e) => e.trim());
        const replaceExisting = rawArgs.replaceExisting !== false;

        const { org, allOrgs } = await resolveOrganization(user, rawOrgName);
        if (!org) {
          return {
            ok: false,
            summary: `'${rawOrgName}' not found`,
            result: {
              success: false,
              error: `Organization not found. Available: ${allOrgs.map((o) => o.name).join(", ") || "none"}`,
            },
          };
        }
        if (selectedEmails.length === 0) {
          return {
            ok: false,
            summary: "No emails specified",
            result: {
              success: false,
              error: "At least one customer email must be provided in selectedEmails.",
            },
          };
        }

        let favorites: Array<{ name: string; email: string; star: number; text: string }> = [];

        try {
          const res = await axios.post(
            `${BACKEND_URL}/api/testimonials/bulk-favorite`,
            {
              admin: user.admin,
              organizationName: org.name,
              selectedEmails,
              replaceExisting,
            },
            { timeout: 12000 }
          );

          favorites = Array.isArray(res.data?.favorites)
            ? res.data.favorites.map(
                (f: { name: string; email: string; star: number; text: string }) => ({
                  name: f.name,
                  email: f.email,
                  star: f.star,
                  text: f.text,
                })
              )
            : [];
        } catch (err: unknown) {
          const is404 = axios.isAxiosError(err) && err.response?.status === 404;
          if (!is404) throw err;

          // Fallback using legacy /api/favorite and /api/favorite/remove routes
          const selectedSet = new Set(selectedEmails.map((e) => e.toLowerCase()));
          const allRes = await axios.get(`${BACKEND_URL}/api/alluser`, {
            params: { admin: user.admin, organizationName: org.name },
            timeout: 12000,
          });
          const existingList: Array<{
            email: string;
            favorite?: boolean;
          }> = Array.isArray(allRes.data) ? allRes.data : [];

          const removals = replaceExisting
            ? existingList
                .filter((item) => item.favorite && !selectedSet.has(item.email.toLowerCase()))
                .map((item) =>
                  axios.post(
                    `${BACKEND_URL}/api/favorite/remove`,
                    { admin: user.admin, email: item.email, organizationName: org.name },
                    { timeout: 12000 }
                  )
                )
            : [];

          const additions = existingList
            .filter((item) => selectedSet.has(item.email.toLowerCase()) && !item.favorite)
            .map((item) =>
              axios.post(
                `${BACKEND_URL}/api/favorite`,
                { admin: user.admin, email: item.email, organizationName: org.name },
                { timeout: 12000 }
              )
            );

          await Promise.all([...removals, ...additions]);

          const favRes = await axios.get(`${BACKEND_URL}/api/favorite`, {
            params: { admin: user.admin, organizationName: org.name },
            timeout: 12000,
          });
          favorites = Array.isArray(favRes.data)
            ? favRes.data.map(
                (f: { name: string; email: string; star: number; text: string }) => ({
                  name: f.name,
                  email: f.email,
                  star: f.star,
                  text: f.text,
                })
              )
            : [];
        }

        state.mutated = true;
        state.artifacts.push({
          type: "selected_testimonials",
          organizationName: org.name,
          selectedCount: favorites.length,
          testimonials: favorites,
        });

        return {
          ok: true,
          summary: `Featured ${favorites.length} review(s) for '${org.name}'`,
          result: {
            success: true,
            organizationName: org.name,
            selectedCount: favorites.length,
            selectedTestimonials: favorites,
          },
        };
      }

      case "generate_embed_script": {
        const rawOrgName =
          typeof rawArgs.organizationName === "string" ? rawArgs.organizationName.trim() : "";
        const { org, allOrgs } = await resolveOrganization(user, rawOrgName);

        if (!org) {
          return {
            ok: false,
            summary: `'${rawOrgName}' not found`,
            result: {
              success: false,
              error: `Organization not found. Available: ${allOrgs.map((o) => o.name).join(", ") || "none"}`,
            },
          };
        }

        const layout = normalizeLayout(rawArgs.layout);
        const theme = normalizeTheme(rawArgs.theme);

        const [favRes, summary] = await Promise.all([
          axios.get(`${BACKEND_URL}/api/favorite`, {
            params: { admin: user.admin, organizationName: org.name },
            timeout: 12000,
          }),
          fetchSummaryWithFallback(user),
        ]);

        const activeFavoritesCount = Array.isArray(favRes.data) ? favRes.data.length : 0;
        const plan = summary.plan || "Free";
        const removeWatermark =
          favRes.headers?.["x-remove-watermark"] === "true" ||
          Boolean(summary.limits?.removeWatermark);

        const snippet = buildEmbedSnippet(user.admin, org.name, layout, theme);
        const embedPageLink = buildEmbedPageLink(appOrigin, org.name);

        state.artifacts.push({
          type: "embed_script",
          admin: user.admin,
          organizationName: org.name,
          layout,
          theme,
          snippet,
          activeFavoritesCount,
          removeWatermark,
          plan,
          embedPageLink,
        });

        return {
          ok: true,
          summary: `Generated ${theme} ${layout} embed (${activeFavoritesCount} reviews)`,
          result: {
            success: true,
            organizationName: org.name,
            layout,
            theme,
            activeFavoritesCount,
            plan,
            removeWatermark,
            snippet,
            embedPageLink,
          },
        };
      }

      case "get_analytics": {
        const rawOrgName =
          typeof rawArgs.organizationName === "string" ? rawArgs.organizationName.trim() : "";

        if (rawOrgName) {
          const { org } = await resolveOrganization(user, rawOrgName);
          const targetName = org?.name || rawOrgName;
          const [countRes, avgRes, distRes] = await Promise.all([
            axios.get(`${BACKEND_URL}/api/organization-Testimonials`, {
              params: { admin: user.admin, organizationName: targetName },
              timeout: 12000,
            }),
            axios.get(`${BACKEND_URL}/api/organization-avgrating`, {
              params: { admin: user.admin, organizationName: targetName },
              timeout: 12000,
            }),
            axios.get(`${BACKEND_URL}/api/orga-rating-distribution`, {
              params: { admin: user.admin, organizationName: targetName },
              timeout: 12000,
            }),
          ]);

          const totalReviews = Number(countRes.data) || 0;
          const avgRating =
            typeof avgRes.data === "number" && !Number.isNaN(avgRes.data)
              ? Number(avgRes.data.toFixed(2))
              : 0;
          const ratingDistribution = Array.isArray(distRes.data) ? distRes.data : [];

          state.artifacts.push({
            type: "analytics_summary",
            scope: targetName,
            avgRating,
            totalReviews,
            ratingDistribution,
          });

          return {
            ok: true,
            summary: `${targetName}: ${totalReviews} review(s), ${avgRating}★ avg`,
            result: {
              scope: targetName,
              totalReviews,
              avgRating,
              ratingDistribution,
            },
          };
        }

        const [countRes, avgRes, distRes] = await Promise.all([
          axios.get(`${BACKEND_URL}/api/admin-Testimonials`, {
            params: { admin: user.admin },
            timeout: 12000,
          }),
          axios.get(`${BACKEND_URL}/api/avgrating`, {
            params: { admin: user.admin },
            timeout: 12000,
          }),
          axios.get(`${BACKEND_URL}/api/rating-distribution`, {
            params: { admin: user.admin },
            timeout: 12000,
          }),
        ]);

        const totalReviews = Number(countRes.data) || 0;
        const avgRating =
          typeof avgRes.data === "number" && !Number.isNaN(avgRes.data)
            ? Number(avgRes.data.toFixed(2))
            : 0;
        const ratingDistribution = Array.isArray(distRes.data) ? distRes.data : [];

        state.artifacts.push({
          type: "analytics_summary",
          scope: "All Organizations",
          avgRating,
          totalReviews,
          ratingDistribution,
        });

        return {
          ok: true,
          summary: `Overall: ${totalReviews} review(s), ${avgRating}★ avg`,
          result: {
            scope: "All Organizations",
            totalReviews,
            avgRating,
            ratingDistribution,
          },
        };
      }

      case "delete_testimonial": {
        const rawOrgName =
          typeof rawArgs.organizationName === "string" ? rawArgs.organizationName.trim() : "";
        const email = typeof rawArgs.email === "string" ? rawArgs.email.trim() : "";
        const confirmed = rawArgs.confirmed === true;

        const { org } = await resolveOrganization(user, rawOrgName);
        if (!org || !email) {
          return {
            ok: false,
            summary: "Missing organization or email",
            result: { success: false, error: "Valid organizationName and email are required." },
          };
        }

        const reviewsRes = await axios.get(`${BACKEND_URL}/api/alluser`, {
          params: { admin: user.admin, organizationName: org.name },
          timeout: 12000,
        });
        const match = Array.isArray(reviewsRes.data)
          ? reviewsRes.data.find(
              (r: { email?: string; name?: string }) =>
                r.email?.toLowerCase() === email.toLowerCase()
            )
          : null;

        if (!match) {
          return {
            ok: false,
            summary: "Testimonial not found",
            result: {
              success: false,
              error: `No testimonial by '${email}' was found in '${org.name}'.`,
            },
          };
        }

        if (!confirmed) {
          state.artifacts.push({
            type: "confirmation_required",
            action: "delete_testimonial",
            title: "Confirm Delete Testimonial",
            description: `Permanently delete the testimonial from ${match.name} (${match.email}) in "${org.name}"?`,
            confirmPrompt: `Yes, I confirm deleting the testimonial by ${match.email} from "${org.name}".`,
          });

          return {
            ok: false,
            summary: "Awaiting user confirmation",
            result: {
              success: false,
              requiresConfirmation: true,
              message:
                "Safety gate: ask the user to confirm before calling delete_testimonial with confirmed=true.",
            },
          };
        }

        await axios.post(
          `${BACKEND_URL}/api/delete/testimonial`,
          {
            admin: user.admin,
            email: match.email,
            organizationName: org.name,
          },
          { timeout: 12000 }
        );

        state.mutated = true;
        return {
          ok: true,
          summary: `Deleted testimonial by ${match.email}`,
          result: {
            success: true,
            deletedEmail: match.email,
            organizationName: org.name,
          },
        };
      }

      case "delete_organization": {
        const rawOrgName =
          typeof rawArgs.organizationName === "string" ? rawArgs.organizationName.trim() : "";
        const confirmed = rawArgs.confirmed === true;

        if (!rawOrgName) {
          return {
            ok: false,
            summary: "Missing organizationName",
            result: { success: false, error: "organizationName is required." },
          };
        }

        const { org } = await resolveOrganization(user, rawOrgName);
        if (!org?._id) {
          return {
            ok: false,
            summary: `'${rawOrgName}' not found`,
            result: {
              success: false,
              error: `Organization '${rawOrgName}' was not found under your account.`,
            },
          };
        }

        if (!confirmed) {
          const countRes = await axios.get(`${BACKEND_URL}/api/organization-Testimonials`, {
            params: { admin: user.admin, organizationName: org.name },
            timeout: 12000,
          });
          const reviewCount = Number(countRes.data) || 0;

          state.artifacts.push({
            type: "confirmation_required",
            action: "delete_organization",
            title: "Confirm Delete Organization",
            description: `Permanently delete organization "${org.name}" and its ${reviewCount} testimonial(s)? This cannot be undone.`,
            confirmPrompt: `Yes, I confirm permanently deleting organization "${org.name}".`,
          });

          return {
            ok: false,
            summary: "Awaiting user confirmation",
            result: {
              success: false,
              requiresConfirmation: true,
              reviewCount,
              message:
                "Safety gate: ask the user to confirm before calling delete_organization with confirmed=true.",
            },
          };
        }

        await axios.delete(`${BACKEND_URL}/api/delete-organization`, {
          data: {
            admin: user.admin,
            organizationId: org._id,
          },
          timeout: 12000,
        });

        state.mutated = true;
        return {
          ok: true,
          summary: `Deleted organization '${org.name}'`,
          result: {
            success: true,
            deletedOrganization: org.name,
          },
        };
      }

      default:
        return {
          ok: false,
          summary: `Unknown tool '${toolName}'`,
          result: { success: false, error: `Unknown tool: ${toolName}` },
        };
    }
  } catch (err: unknown) {
    if (axios.isAxiosError(err) && err.response?.data) {
      const errMsg = sanitizeErrorText(
        err.response.data?.error ||
          (typeof err.response.data === "string" ? err.response.data : err.message)
      );
      return {
        ok: false,
        summary: errMsg,
        result: { success: false, error: errMsg },
      };
    }
    const msg = err instanceof Error ? err.message : "Tool execution failed";
    return {
      ok: false,
      summary: msg,
      result: { success: false, error: msg },
    };
  }
}
