import { Router } from "express";
import { error, success } from "../../lib/response";
import { getPublishedPost, listPublishedPosts } from "../../lib/blog";

const router = Router();

router.get("/blog/posts", (_req, res) => {
  const posts = listPublishedPosts();
  return success(res, posts);
});

router.get("/blog/posts/:slug", (req, res) => {
  const post = getPublishedPost(req.params.slug);
  if (!post) {
    return error(res, 404, "not_found", "Blog post not found");
  }
  return success(res, post);
});

export default router;
