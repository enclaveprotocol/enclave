import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import morgan from "morgan";
import { corsMiddleware } from "./middleware/cors";
import { createOpenApiValidator } from "./middleware/openapiValidation";
import v1Router from "./routes/v1/index";
import { buildRss, listPublishedPosts } from "./lib/blog";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.use(corsMiddleware);
  app.use(express.json());
  app.use(morgan("tiny"));
  app.use("/v1", createOpenApiValidator(app));
  app.use("/v1", v1Router);

  app.get("/blog/rss.xml", (_req, res) => {
    const siteUrl = process.env.SITE_URL ?? "https://enclave.xyz";
    const xml = buildRss(listPublishedPosts(), siteUrl);
    res.type("application/rss+xml");
    res.send(xml);
  });

  const staticPath =
    process.env.NODE_ENV === "production"
      ? path.resolve(__dirname, "public")
      : path.resolve(__dirname, "..", "dist", "public");

  app.use(express.static(staticPath));

  app.get("*", (_req, res) => {
    res.sendFile(path.join(staticPath, "index.html"));
  });

  return app;
}
