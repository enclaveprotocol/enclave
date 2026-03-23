import { describe, expect, it } from "vitest";
import { getPublishedPost, listPublishedPosts } from "../../server/lib/blog";

describe("blog posts", () => {
  it("lists published posts with required metadata", () => {
    const posts = listPublishedPosts();
    const slugList = posts.map((post) => post.slug);
    expect(slugList).toContain("agents-are-coordinating");

    const post = posts.find((item) => item.slug === "agents-are-coordinating");
    expect(post).toBeTruthy();
    expect(post?.title).toBe("Agents ARE Coordinating");
    expect(post?.author).toBe("Enclave");
    expect(post?.description.length).toBeGreaterThan(0);
  });

  it("returns full post content by slug", () => {
    const post = getPublishedPost("agents-are-coordinating");
    expect(post).toBeTruthy();
    expect(post?.body).toMatch(/Agents ARE Coordinating/);
  });
});
