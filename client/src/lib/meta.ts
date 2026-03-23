export type PageMeta = {
  title: string;
  description?: string;
  image?: string;
  url?: string;
  type?: string;
};

type MetaSnapshot = {
  title: string;
  description: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  ogUrl: string | null;
  ogType: string | null;
  twitterCard: string | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImage: string | null;
  canonical: string | null;
};

function getMetaTag(attr: "name" | "property", key: string) {
  return document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
}

function ensureMetaTag(attr: "name" | "property", key: string) {
  let tag = getMetaTag(attr, key);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  return tag;
}

function getCanonicalLink() {
  return document.querySelector("link[rel=\"canonical\"]") as HTMLLinkElement | null;
}

function ensureCanonicalLink() {
  let link = getCanonicalLink();
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  return link;
}

function snapshotMeta(): MetaSnapshot {
  return {
    title: document.title,
    description: getMetaTag("name", "description")?.getAttribute("content") ?? null,
    ogTitle: getMetaTag("property", "og:title")?.getAttribute("content") ?? null,
    ogDescription: getMetaTag("property", "og:description")?.getAttribute("content") ?? null,
    ogImage: getMetaTag("property", "og:image")?.getAttribute("content") ?? null,
    ogUrl: getMetaTag("property", "og:url")?.getAttribute("content") ?? null,
    ogType: getMetaTag("property", "og:type")?.getAttribute("content") ?? null,
    twitterCard: getMetaTag("name", "twitter:card")?.getAttribute("content") ?? null,
    twitterTitle: getMetaTag("name", "twitter:title")?.getAttribute("content") ?? null,
    twitterDescription: getMetaTag("name", "twitter:description")?.getAttribute("content") ?? null,
    twitterImage: getMetaTag("name", "twitter:image")?.getAttribute("content") ?? null,
    canonical: getCanonicalLink()?.getAttribute("href") ?? null,
  };
}

function applySnapshot(snapshot: MetaSnapshot) {
  document.title = snapshot.title;
  if (snapshot.description !== null) {
    ensureMetaTag("name", "description").setAttribute("content", snapshot.description);
  }
  if (snapshot.ogTitle !== null) {
    ensureMetaTag("property", "og:title").setAttribute("content", snapshot.ogTitle);
  }
  if (snapshot.ogDescription !== null) {
    ensureMetaTag("property", "og:description").setAttribute("content", snapshot.ogDescription);
  }
  if (snapshot.ogImage !== null) {
    ensureMetaTag("property", "og:image").setAttribute("content", snapshot.ogImage);
  }
  if (snapshot.ogUrl !== null) {
    ensureMetaTag("property", "og:url").setAttribute("content", snapshot.ogUrl);
  }
  if (snapshot.ogType !== null) {
    ensureMetaTag("property", "og:type").setAttribute("content", snapshot.ogType);
  }
  if (snapshot.twitterCard !== null) {
    ensureMetaTag("name", "twitter:card").setAttribute("content", snapshot.twitterCard);
  }
  if (snapshot.twitterTitle !== null) {
    ensureMetaTag("name", "twitter:title").setAttribute("content", snapshot.twitterTitle);
  }
  if (snapshot.twitterDescription !== null) {
    ensureMetaTag("name", "twitter:description").setAttribute("content", snapshot.twitterDescription);
  }
  if (snapshot.twitterImage !== null) {
    ensureMetaTag("name", "twitter:image").setAttribute("content", snapshot.twitterImage);
  }
  if (snapshot.canonical !== null) {
    ensureCanonicalLink().setAttribute("href", snapshot.canonical);
  }
}

export function applyPageMeta(meta: PageMeta) {
  const previous = snapshotMeta();
  const url = meta.url ?? window.location.href;
  const rawImage = meta.image ?? "/images/mascot.png";
  const image = rawImage.startsWith("http")
    ? rawImage
    : new URL(rawImage, window.location.origin).toString();

  document.title = meta.title;
  if (meta.description) {
    ensureMetaTag("name", "description").setAttribute("content", meta.description);
  }

  ensureMetaTag("property", "og:title").setAttribute("content", meta.title);
  ensureMetaTag("property", "og:description").setAttribute(
    "content",
    meta.description ?? ""
  );
  ensureMetaTag("property", "og:type").setAttribute("content", meta.type ?? "article");
  ensureMetaTag("property", "og:url").setAttribute("content", url);
  ensureMetaTag("property", "og:image").setAttribute("content", image);

  ensureMetaTag("name", "twitter:card").setAttribute("content", "summary_large_image");
  ensureMetaTag("name", "twitter:title").setAttribute("content", meta.title);
  ensureMetaTag("name", "twitter:description").setAttribute(
    "content",
    meta.description ?? ""
  );
  ensureMetaTag("name", "twitter:image").setAttribute("content", image);

  ensureCanonicalLink().setAttribute("href", url);

  return () => applySnapshot(previous);
}
