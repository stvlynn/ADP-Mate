# ADP Chat UI

Chat-centric front end for the Tencent Cloud Agent Development Platform (ADP). The application is built with React and TypeScript, connects to ADP chatbots over WebSocket or SSE, and provides a polished embeddable experience that can be deployed on Vercel in minutes.

## Live Demo

- Hosted example: [adp-chat-ui.vercel.app](https://adp-chat-ui.vercel.app)
- Demo video & screenshots: `public/` contains ready-to-share assets.

## Highlights

- **Realtime chat** – Dual transport support (WS / SSE) with automatic token bootstrapping.
- **Embeddable widget** – Drop-in script (`embed.min.js`) renders a floating chat bubble with animated transitions.
- **Proxy ready** – Local token proxy (Node) mirrors the production serverless handler for consistent credentials handling.
- **Type-safe UI** – React functional components in TypeScript, Less modules for themeable styling, Tailwind tokens for utility tweaks.

## Quick Start

```bash
git clone https://github.com/stvlynn/ADP-Chat-UI.git
cd ADP-Chat-UI
npm install
cp .env.local.example .env.local
# populate the variables listed below
npm run dev
```

### Required Environment Variables

| Variable | Purpose | Notes |
| --- | --- | --- |
| `TENCENT_SECRET_ID` | Tencent Cloud API SecretId | Required for token generation |
| `TENCENT_SECRET_KEY` | Tencent Cloud API SecretKey | Pair with `TENCENT_SECRET_ID` |
| `TENCENT_APP_ID` | ADP application ID | Used as `bot_app_key` for SSE |
| `REACT_APP_ACCESS_TYPE` | `ws` (default) or `sse` | Determines the transport at build time |
| `WS_BASE_URL` / `SSE_BASE_URL` | Optional overrides | Defaults hit the hosted ADP endpoints |

> Tip: run `npm run validate-config` anytime to ensure `.env.local` is detected and values are masked correctly.

## Development Workflow

| Command | Description |
| --- | --- |
| `npm run dev` | Webpack dev server + local proxy (default workflow) |
| `npm run start:react` | CRA dev server without the proxy (React-only debugging) |
| `npm run build` | Production bundle (Webpack, outputs to `dist/`) |
| `npm run build:react` | CRA production fallback |
| `npm test` | Jest + React Testing Library |
| `npm run validate-config` | Prints masked credential status |

### Project Layout

```
src/
  components/        # Shared UI widgets
  manage/            # Chat runtime helpers (SSE, WS, event hub)
  pages/             # Top-level views (ChatApp, dashboard, auth)
  styles/            # Less entry points and Tailwind tokens
  utils/             # Cross-cutting helpers
api/                 # Vercel serverless endpoints (token proxy)
scripts/index.tsx    # Local token proxy bootstrap
```

## Deployment

### One-click on Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fstvlynn%2FADP-Chat-UI)

1. Provide the required environment variables within Vercel.
2. Trigger the deploy and wait for the first build.
3. Use the generated domain for embeds or standalone demos.

### Manual Deploy

1. Push the repository to your own GitHub account.
2. Import the project in Vercel (or your preferred platform).
3. Configure the same environment variables.
4. Deploy and confirm the `/getDemoToken` endpoint resolves with masked credentials.

## Embedding the Chat Widget

### Minimal Script (Recommended)

```html
<script>
  window.adpChatbotConfig = { baseUrl: 'https://your-domain.vercel.app' };
</script>
<script src="https://your-domain.vercel.app/embed.min.js" defer></script>
```

Configuration options (all optional): `width`, `height`, `right`, `bottom`, `bubbleColor`, `iframePath`, `allow`. The widget exposes `window.ADPChatbot.open()`, `.close()`, and `.toggle()` for custom triggers.

### Inline iFrame

```html
<iframe
  src="https://your-domain.vercel.app"
  style="width:100%;height:600px;border:0;border-radius:12px"
  allow="clipboard-write *; microphone; camera">
</iframe>
```

## Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/new-capability`).
2. Make sure `npm test` and `npm run build` pass.
3. Preview the widget locally (`npm run dev`).
4. Submit a PR with a Conventional Commit-style title (`feat:`, `fix:`, etc.), describe behaviour changes, and attach screenshots for UI updates.

## Support & Resources

- ADP Platform: [lke.cloud.tencent.com](https://lke.cloud.tencent.com)
- Tencent Cloud API Keys: [console.cloud.tencent.com/cam/capi](https://console.cloud.tencent.com/cam/capi)
- Issues & feature requests: [GitHub Issues](https://github.com/stvlynn/ADP-Chat-UI/issues)

---

Made with ❤ by the ADP Chat UI contributors. Pull requests welcome!
