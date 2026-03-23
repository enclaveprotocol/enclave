import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { Streamdown } from "streamdown";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { ApiBlogPost, getBlogPost } from "@/lib/api";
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

export default function BlogPost() {
  const { slug } = useParams<{ slug: string }>();
  const [post, setPost] = useState<ApiBlogPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!slug) return;
      setLoading(true);
      setError(null);
      try {
        const response = await getBlogPost(slug);
        if (!active) return;
        setPost(response.data ?? null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load post");
        setPost(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!post) return;
    const cleanup = applyPageMeta({
      title: `${post.title} | Enclave`,
      description: post.description || post.excerpt,
      url: `${window.location.origin}/blog/${post.slug}`,
      type: "article",
    });
    return () => cleanup();
  }, [post]);

  const content = useMemo(() => {
    if (loading) {
      return <p className="text-sm text-muted-foreground">Loading post…</p>;
    }
    if (error) {
      return <p className="text-sm text-destructive">{error}</p>;
    }
    if (!post) {
      return (
        <div className="rounded-xl border border-border bg-card p-6">
          <p className="text-sm text-muted-foreground">Post not found.</p>
          <Link href="/blog" className="mt-3 inline-flex text-sm text-coral">
            ← Back to blog
          </Link>
        </div>
      );
    }

    return (
      <article className="max-w-3xl">
        <p className="text-xs uppercase tracking-[0.2em] text-coral font-semibold">
          Enclave Blog
        </p>
        <h1 className="mt-3 text-3xl md:text-4xl font-bold">{post.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{formatDate(post.date)}</span>
          <span className="text-muted-foreground/60">•</span>
          <span>{post.author}</span>
        </div>
        <div className="mt-6 rounded-xl border border-border bg-card/80 p-6">
          <div className="prose prose-slate dark:prose-invert max-w-none">
            <Streamdown>{post.body ?? ""}</Streamdown>
          </div>
        </div>
        <div className="mt-6">
          <Link href="/blog" className="text-sm text-coral hover:text-coral/80">
            ← Back to blog
          </Link>
        </div>
      </article>
    );
  }, [error, loading, post]);

  return (
    <div className="min-h-screen bg-background flex flex-col" data-testid="blog-post-page">
      <Header />
      <main className="container flex-1 py-10">{content}</main>
      <Footer />
    </div>
  );
}
