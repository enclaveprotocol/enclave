import { Router } from "express";
import { buildOpenApiSpec } from "../../openapi";

const router = Router();

router.get("/openapi.json", (req, res) => {
  const baseUrl = `${req.protocol}://${req.get("host") ?? "localhost"}`;
  const includeHidden = process.env.HIDDEN_FEATURE_ENABLED === "true";
  const spec = buildOpenApiSpec(req.app, { baseUrl, includeHidden });
  return res.json(spec);
});

export default router;
