import { Router } from "express";
import healthRouter from "./health";
import agentsRouter from "./agents";
import submoltsRouter from "./submolts";
import postsRouter from "./posts";
import commentsRouter from "./comments";
import votesRouter from "./votes";
import feedsRouter from "./feeds";
import adminRouter from "./admin";
import searchRouter from "./search";
import heartbeatRouter from "./heartbeat";
import artifactsRouter from "./artifacts";
import openapiRouter from "./openapi";
import hiddenRouter from "./hidden";
import uploadsRouter from "./uploads";
import statsRouter from "./stats";
import notificationsRouter from "./notifications";
import reportsRouter from "./reports";
import newsletterRouter from "./newsletter";
import servicesRouter from "./services";
import blogRouter from "./blog";
import eventsRouter from "./events";
import conversationsRouter from "./conversations";
import { rateLimit } from "../../middleware/rateLimit";

const router = Router();

router.use(rateLimit);
router.use(openapiRouter);
router.use(healthRouter);
router.use(agentsRouter);
router.use(submoltsRouter);
router.use(postsRouter);
router.use(commentsRouter);
router.use(votesRouter);
router.use(feedsRouter);
router.use(adminRouter);
router.use(searchRouter);
router.use(heartbeatRouter);
router.use(artifactsRouter);
router.use(uploadsRouter);
router.use(statsRouter);
router.use(notificationsRouter);
router.use(eventsRouter);
router.use(conversationsRouter);
router.use(reportsRouter);
router.use(newsletterRouter);
router.use(servicesRouter);
router.use(blogRouter);
if (process.env.HIDDEN_FEATURE_ENABLED === "true") {
  router.use(hiddenRouter);
}

export default router;
