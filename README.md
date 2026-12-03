# TestimonialSpace

Collect, curate, analyze, and embed authentic customer testimonials with ease. TestimonialSpace is a full-stack SaaS platform built with Next.js 15, Express, MongoDB, Clerk, Stripe, and an integrated **Task-Performing AI Agent** powered by multi-provider LLM function calling.

**Live demo:** [testimonialspace.vercel.app](https://testimonialspace.vercel.app)

![TestimonialSpace](screenshots/landing.png)

---

## Features

- **Customizable Testimonial Spaces**
<!-- : Create organizations with custom titles, collection prompts, and logos (with automatic initials fallback). -->
- **Public Collection Forms**
<!-- : Shareable `/collection-form/[admin]/[organization]` links to collect text and photo testimonials with 1–5 star ratings. -->
- **AI Task-Performing Agent (`AgentChat`)**
<!-- : -->
  <!-- - Natural-language chat drawer for signed-in users (`app/api/agent`). -->
  <!-- - Automatically creates/updates organizations, generates shareable review links, reads & summarizes customer feedback, selects the best testimonials for embedding, builds website embed scripts, views rating analytics, and deletes items behind a 2-step confirmation gate. -->
  <!-- - **Resilient 3-Tier LLM Fallback**: **OpenRouter** (`openrouter/free`) → **Google Gemini** (`gemini-2.5-flash` via `@google/genai`) → **Local Ollama** (`llama3.2:latest`). -->
- **One-Click Website Embeds**
<!-- : Embeddable widgets in 4 layouts (`grid`, `autoscroll`, `topthree`, `slider`) with `light` and `dark` themes (`public/*.js`). -->
- **Subscription Plans & Quota Enforcement (Stripe)**
<!-- : -->
  <!-- - **Free ($0)**: 1 organization, up to 50 testimonials, basic analytics, embed watermark enabled. -->
  <!-- - **Standard ($6/mo)**: Up to 3 organizations, unlimited testimonials, watermark removed (`X-Remove-Watermark: true`). -->
  <!-- - **Pro ($12/mo)**: Unlimited organizations, unlimited testimonials, watermark removed, all Pro features. -->
- **Analytics Dashboard**
<!-- : Track total testimonials, average star ratings, rating distributions, and recent reviews with live updates after AI agent actions. -->
<!-- - **Clerk Authentication**: Secure sign-in, sign-up, and server-side session verification. -->

---
### Dashboard

Plan status, quota usage, average rating, rating distribution, your testimonial spaces and the latest reviews at a glance.

![Dashboard](screenshots/dashboard.png)

### AI Task-Performing Agent

Ask in plain English and the agent runs the task with tool calls, then shows rich action cards: creating an organization, picking the best 5 testimonials and building the embed script, and enforcing plan limits.

![AI Agent](screenshots/ai-agent.png)

### One-Click Website Embeds

Copy a single snippet, choose from 4 layouts (`Grid`, `Auto Scroll`, `Top Three`, `Slider`), switch between light and dark themes, and check the live preview.

![Embed](screenshots/embed.png)

### Subscription Plans

Free, Standard ($6/mo) and Pro ($12/mo), powered by Stripe Checkout.

![Pricing](screenshots/pricing.png)

---

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Clerk (`@clerk/nextjs`), Stripe (`@stripe/stripe-js`, `stripe`), `@google/genai`, Axios, Lucide React
- **Backend**: Node.js, Express 4, MongoDB & Mongoose 8, Zod, CORS, dotenv

<!-- ---

## Project Structure

```text
Next-Client/
├── app/
│   ├── api/
│   │   ├── agent/route.ts         # AI Agent orchestrator (Clerk-verified + tool loop)
│   │   ├── standard/route.js      # Stripe Checkout session ($6/mo Standard)
│   │   ├── pro/route.js           # Stripe Checkout session ($12/mo Pro)
│   │   └── verify-session/        # Stripe session verification
│   ├── collection-form/[admin]/[organization]/
│   ├── components/
│   │   ├── AgentChat.tsx          # Floating AI Agent drawer + rich action cards
│   │   ├── Alltestimonial.tsx
│   │   ├── Favoritetestimonial.tsx
│   │   ├── Header.tsx
│   │   └── ...
│   ├── create-organization/
│   ├── dashboard/
│   ├── embed/[organame]/
│   ├── organization/[organame]/
│   ├── settings/                  # Plan status, upgrades & org management
│   ├── success/ & cancel/         # Stripe payment callbacks
├── lib/
│   ├── agent-auth.ts              # Server-side Clerk identity resolver
│   ├── agent-tools.ts             # Function declarations & backend tool handlers
│   ├── llm-provider.ts            # OpenRouter -> Gemini -> Ollama fallback client
│   ├── llm-types.ts
│   └── config.ts                  # BACKEND_URL & logo helpers
├── public/
│   ├── grid.js, autoscroll.js, slider.js, topthree.js
├── screenshots/                   # README images
└── backend/
    ├── api/index.js               # Express app, CORS & Vercel serverless entry
    ├── database/database.js       # Cached Mongoose connection & schemas
    ├── routes/router.js           # REST API, plan limits & analytics endpoints
    ├── zod/zod.js                 # Request validation schemas
    ├── seed_novatech.js           # Sample test data seeder for NovaTech
    └── vercel.json
``` -->

---