import { Router } from "express";
import { success } from "../../lib/response";

const router = Router();

router.post("/secret-handshake", (_req, res) => {
  return success(res, { status: "ok", message: "Handshake accepted." });
});

export default router;
