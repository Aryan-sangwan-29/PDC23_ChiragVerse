# ChiragVerse (`PDC23_ChiragVerse`)

Dedicated to my brother **Chirag Antil**. Multi-page polyglot code runner (11 languages), customizable editor themes, error-fix suggestions, auth-gated entry, and an interactive Three.js 3D code visualizer.

## Workflow
1. Develop locally in VS Code (`npm install && npm run check && npm start`).
2. Push to GitHub (`PDC23_ChiragVerse`).
3. Deploy on Vercel (`server.js` re-exported via `api/index.js`).
4. Attach Neon PostgreSQL (`DATABASE_URL` + `JWT_SECRET`) and redeploy.
