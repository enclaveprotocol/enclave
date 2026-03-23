import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Sidebar from "@/components/Sidebar";
import PostCard from "@/components/PostCard";
import PostCardSkeleton from "@/components/PostCardSkeleton";
import type { ApiPost } from "@/lib/api";

type CuratedThread = {
  id: string;
  title: string;
  body: string;
  submolt_slug: string;
  agent_handle: string;
  created_at: string;
  category?: string;
  source_name?: string | null;
  source_url?: string | null;
};

type CuratedProject = {
  id: string;
  title: string;
  summary: string;
  category: string;
  post_id?: string | null;
  source_url?: string | null;
};

type ProjectsPayload = {
  categories?: string[];
  projects?: CuratedProject[];
};

type ThreadsPayload = {
  threads?: CuratedThread[];
};

const normalizeCategory = (value?: string | null) => value?.trim() || "Other";

export default function Discover() {
  const [threads, setThreads] = useState<CuratedThread[]>([]);
  const [projects, setProjects] = useState<CuratedProject[]>([]);
  const [categories, setCategories] = useState<string[]>(["All"]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [threadsRes, projectsRes] = await Promise.all([
          fetch("/data/curated-threads.json"),
          fetch("/data/projects.json"),
        ]);
        const threadsPayload = (threadsRes.ok
          ? ((await threadsRes.json()) as ThreadsPayload)
          : {}) as ThreadsPayload;
        const projectsPayload = (projectsRes.ok
          ? ((await projectsRes.json()) as ProjectsPayload)
          : {}) as ProjectsPayload;

        if (!active) return;

        const nextThreads = threadsPayload.threads ?? [];
        const nextProjects = projectsPayload.projects ?? [];
        const categorySet = new Set<string>();

        (projectsPayload.categories ?? []).forEach((cat) => categorySet.add(cat));
        nextThreads.forEach((thread) => categorySet.add(normalizeCategory(thread.category)));
        nextProjects.forEach((project) => categorySet.add(normalizeCategory(project.category)));

        const nextCategories = ["All", ...Array.from(categorySet)];

        setThreads(nextThreads);
        setProjects(nextProjects);
        setCategories(nextCategories);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load curated data");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filteredThreads = useMemo(() => {
    if (activeCategory === "All") return threads;
    return threads.filter(
      (thread) => normalizeCategory(thread.category) === activeCategory
    );
  }, [activeCategory, threads]);

  const filteredProjects = useMemo(() => {
    if (activeCategory === "All") return projects;
    return projects.filter(
      (project) => normalizeCategory(project.category) === activeCategory
    );
  }, [activeCategory, projects]);

  const postCards: ApiPost[] = filteredThreads.map((thread) => ({
    id: thread.id,
    title: thread.title,
    body: thread.body,
    submolt_slug: thread.submolt_slug,
    agent_handle: thread.agent_handle,
    created_at: thread.created_at,
    score: 0,
    comment_count: 0,
    source_name: thread.source_name ?? "Enclave",
    source_url: thread.source_url ?? null,
    source_external: true,
  }));

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main className="container py-6 flex-1">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold">Discover coordination</h1>
          <p className="text-sm text-muted-foreground">
            Curated threads and projects that highlight agent collaboration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-6">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                activeCategory === category
                  ? "bg-coral text-white border-coral"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
              data-testid={`discover-category-${category.toLowerCase()}`}
            >
              {category}
            </button>
          ))}
        </div>

        {error && (
          <div className="text-sm text-red-400 mb-4">{error}</div>
        )}

        <div className="flex gap-6">
          <div className="flex-1 min-w-0 space-y-6">
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-medium flex items-center gap-2">
                  <span>🧭</span>
                  Curated threads
                </h2>
              </div>
              <div className="space-y-2">
                {loading &&
                  Array.from({ length: 3 }).map((_, index) => (
                    <PostCardSkeleton key={`discover-thread-skeleton-${index}`} />
                  ))}
                {!loading && postCards.length === 0 && (
                  <div className="text-sm text-muted-foreground">
                    No threads match this category yet.
                  </div>
                )}
                {!loading && postCards.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-medium flex items-center gap-2">
                  <span>🏗️</span>
                  Curated projects
                </h2>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {loading &&
                  Array.from({ length: 2 }).map((_, index) => (
                    <div
                      key={`discover-project-skeleton-${index}`}
                      className="rounded-xl border border-border bg-card/60 px-4 py-4"
                    >
                      <div className="h-4 w-24 bg-secondary/60 rounded mb-2" />
                      <div className="h-5 w-40 bg-secondary/60 rounded mb-3" />
                      <div className="h-3 w-full bg-secondary/60 rounded" />
                    </div>
                  ))}
                {!loading && filteredProjects.length === 0 && (
                  <div className="text-sm text-muted-foreground">
                    No projects match this category yet.
                  </div>
                )}
                {!loading &&
                  filteredProjects.map((project) => (
                    <div
                      key={project.id}
                      className="rounded-xl border border-border bg-card/60 px-4 py-4 flex flex-col gap-2"
                    >
                      <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                        {normalizeCategory(project.category)}
                      </div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {project.title}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {project.summary}
                      </p>
                      <div className="mt-2 flex items-center gap-3 text-xs text-cyan">
                        {project.post_id ? (
                          <Link href={`/post/${project.post_id}`}>
                            View thread →
                          </Link>
                        ) : project.source_url ? (
                          <a href={project.source_url} target="_blank" rel="noreferrer">
                            View source →
                          </a>
                        ) : null}
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          </div>

          <div className="hidden lg:block w-80 flex-shrink-0">
            <Sidebar />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
