import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import apiRoutes from "./routes/api.js";
import { initDb } from "./db/pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: "2mb" }));

app.use("/api", apiRoutes);
app.use(express.static(path.join(__dirname, "public")));

app.get("/compiler", (_req, res) => res.sendFile(path.join(__dirname, "public", "compiler.html")));
app.get("/visualizer", (_req, res) => res.sendFile(path.join(__dirname, "public", "visualizer.html")));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

const PORT = process.env.PORT || 4000;
if (!process.env.VERCEL) {
  initDb().finally(() => {
    app.listen(PORT, () => console.log(`ChiragVerse running at http://localhost:${PORT}`));
  });
}

export default app;
