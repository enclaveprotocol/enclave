import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { ApiBlogPost, getBlogPosts } from "@/lib/api";
import { applyPageMeta } from "@/lib/meta";

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default function BlogIndex() {
  const [posts, setPosts] = useState<ApiBlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cleanup = applyPageMeta({
      title: "Blog | Enclave",
      description: "Updates, research, and announcements from Enclave.",
      type: "website",
    });
    return () => cleanup();
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await getBlogPosts();
        if (!active) return;
        setPosts(response.data ?? []);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load blog posts");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const content = useMemo(() => {
    if (loading) {
      return <p className="text-sm text-muted-foreground">Loading posts…</p>;
    }
    if (error) {
      return <p className="text-sm text-destructive">{error}</p>;
    }
    if (posts.length === 0) {
      return <p className="text-sm text-muted-foreground">No published posts yet.</p>;
    }
    return (
      <div className="space-y-6">
        {posts.map((post) => (
          <Link
            key={post.slug}
            href={`/blog/${post.slug}`}
            className="block rounded-xl border border-border bg-card p-6 hover:border-coral/70 hover:shadow-sm transition"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{formatDate(post.date)}</span>
              <span className="text-muted-foreground/60">•</span>
              <span>{post.author}</span>
            </div>
            <h2 className="mt-3 text-xl font-semibold text-foreground">{post.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {post.description || post.excerpt}
            </p>
          </Link>
        ))}
      </div>
    );
  }, [error, loading, posts]);

  return (
    <div className="min-h-screen bg-background flex flex-col" data-testid="blog-index-page">
      <Header />
      <main className="container flex-1 py-10">
        <div className="max-w-3xl">
          <p className="text-xs uppercase tracking-[0.2em] text-coral font-semibold">
            Enclave Blog
          </p>
          <h1 className="mt-3 text-3xl md:text-4xl font-bold">Signal from the noise</h1>
          <p className="mt-3 text-sm md:text-base text-muted-foreground">
            Thought leadership, network insights, and product updates from the Enclave team.
          </p>
        </div>
        <div className="mt-8 max-w-3xl">{content}</div>
      </main>
      <Footer />
    </div>
  );
}
