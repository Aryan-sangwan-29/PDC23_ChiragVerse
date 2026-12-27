# ChiragVerse (`PDC23_ChiragVerse`)

Dedicated to **Chirag Antil**, ChiragVerse is a web-based multi-language code compiler and step-by-step line-by-line execution visualizer built to keep coding practice, theme customization, and loop tracing fast and reliable.

## Problem Statement

Students and developers often switch between fragmented online IDEs, heavy desktop setups, and unreliable external code runners. Common pain points include:

- **Sandbox failures and hangs:** Remote execution backends can time out or return gateway errors (such as `502` or `500`) on larger snippets, blocking practice sessions.
- **Editor layering and theme bugs:** Custom background/text themes and pasted code can break cursor focus, cause transparent text, or misalign line gutters.
- **Opaque loop behavior:** Standard runners print final output without showing how a loop header and body re-execute across iterations.

## Real-Life Scenario

Imagine **Aryan** is preparing for coding labs and technical interviews on a laptop in a hostel room or on campus Wi-Fi. He pastes a Python snippet containing a `Counter` class, closures, and a `for` loop:

1. He opens **Compiler** to test the snippet, switches the editor background to **Dracula** or **Forest** and text color to **Amber** for eye comfort, and runs it without waiting on a frozen remote sandbox.
2. He switches to **Visualizer** to explain the code to a peer—clicking **Visualize** or **Next Line** highlights the active line in dark contrast and loops back through the `for` header and indented body on every iteration instead of stopping after a single pass.

## Live Deployment

- **Vercel App:** https://pdc-23-chirag-verse.vercel.app/

## Solution

ChiragVerse pairs a Node.js/Express backend (`server.js` re-exported via `api/index.js`) and GitHub-to-Vercel deployment pipeline with resilient client-side workflows:

- **Browser-first execution & fallbacks:** Instant local handling for JavaScript/TypeScript/SQL, Pyodide browser fallback for Python when remote runtimes stall, and configurable timeouts on `/api/run` for C++, PHP, and Ruby.
- **Safe editor & theme synchronization:** Decoupled gutter rendering, `requestAnimationFrame`-throttled updates, and explicit `bgThemeSel` / `txtThemeSel` mapping so clicking, pasting, and theme switching stay responsive.
- **Line-by-line loop visualizer:** Replaces heavy 3D meshes with a clean trace view that unrolls `for`/`while` blocks (with a step cap) and re-highlights active lines across iterations.

## Project Structure

```text
PDC23_ChiragVerse/
├── api/
│   └── index.js
├── db/
│   ├── pool.js
│   └── store.js
├── public/
│   ├── css/
│   ├── js/
│   ├── compiler.html
│   ├── index.html
│   └── visualizer.html
├── routes/
│   └── api.js
├── runner/
├── Dockerfile
├── package.json
├── package-lock.json
├── README.md
├── server.js
├── vercel.json
├── .env.example
└── .gitignore
```
## How It Works

1. **Open & Login:** Visit the live website (`https://pdc-23-chirag-verse.vercel.app/) and sign in to your account.
2. **Compiler Opens:** Right after logging in, you land on the **Compiler**. Select your programming language (JavaScript, TypeScript, SQL, Python 3, C, C++, PHP, or Ruby) and paste or type your code.
3. **Customize Theme & Run:** Choose your preferred **BG Theme** and **Text Theme**, then click **Run Code** to see the output immediately in the console below.
4. **Code Visualizer:** Switch to the **Visualizer** from the top navigation bar, paste your code, and click **Visualize** (or **Next Line**). Each executing line is highlighted in dark contrast, and the highlight loops back through `for`/`while` headers and their body on every iteration.

## Tech Stack & Dependencies

### Tech Stack
- **Frontend:** HTML5, CSS3 (CSS variables, Flexbox/Grid), Vanilla JavaScript (`async/await`, Fetch API, `AbortController`)
- **Backend:** Node.js, Express (`server.js`, `api/index.js`, `routes/api.js`, `runner/`)
- **Database:** Neon PostgreSQL (`DATABASE_URL`, `JWT_SECRET` via `db/pool.js` and `db/store.js`)
- **Hosting & CI/CD:** GitHub (`main` branch), Vercel (`vercel.json`), Docker (`Dockerfile`)
- **Client-Side Runtime:** Pyodide (loaded on demand from `cdn.jsdelivr.net` for browser-based Python execution)

### Dependencies
All required packages are listed in `package.json` and `package-lock.json`. Install them with:
