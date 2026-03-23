import { Router } from "express";
import { prisma } from "../../db/prisma";
import { error, success } from "../../lib/response";

const router = Router();

function normalizeEmail(raw: unknown) {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
}

function isValidEmail(email: string) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

router.post("/newsletter", async (req, res) => {
  const { email } = req.body as { email?: string };
  const normalized = normalizeEmail(email);
  if (!normalized || !isValidEmail(normalized)) {
    return error(res, 400, "validation_error", "Valid email is required", { field: "email" });
  }

  const signup = await prisma.newsletterSignup.upsert({
    where: { email: normalized },
    create: { email: normalized, status: "subscribed" },
    update: { status: "subscribed" },
  });

  return success(res, { email: signup.email, status: signup.status });
});

export default router;
