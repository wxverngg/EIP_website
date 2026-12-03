import { supabase } from "@/lib/supabase";

/** Única fuente de noticias publicada en el sitio (Soro AI fue descartado). */
const NEWS_SOURCE = "Instagram";

export interface ArticleContentBlock {
  type: "paragraph" | "heading2" | "heading3" | "quote" | "callout" | "list" | "image";
  content?: string;
  items?: string[];
  caption?: string;
  imageUrl?: string;
}

export interface TocItem {
  id: string;
  title: string;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  summary: string;
  category: string;
  date: string;
  isoDate: string;
  readTime: string;
  imageUrl: string;
  author: {
    name: string;
    role: string;
    avatarUrl?: string;
  };
  featuredInHome: boolean;
  content: ArticleContentBlock[];
  toc: TocItem[];
  externalUrl?: string;
  source?: string;
}

/**
 * Parsea el HTML raw del contenido y genera los bloques y tabla de contenidos (TOC).
 */
function parseHtmlContentToBlocks(rawContent: string): { contentBlocks: ArticleContentBlock[]; toc: TocItem[] } {
  const contentBlocks: ArticleContentBlock[] = [];
  const toc: TocItem[] = [];

  if (!rawContent) {
    return { contentBlocks, toc };
  }

  // ⚠️ ADVERTENCIA: Parsear HTML con regex es inherentemente frágil y propenso a edge cases.
  // Contenido malformado podría causar ReDoS o producir resultados truncados.
  // Considerar migrar a una librería de parsing HTML como 'cheerio' o 'linkedom'.
  if (/<[a-z][\s\S]*>/i.test(rawContent)) {
    const elements = rawContent.match(/<(h[23]|p|ul|ol|blockquote)[^>]*>[\s\S]*?<\/\1>/gi) || [];

    elements.forEach((el) => {
      const h2Match = el.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
      const h3Match = el.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      const pMatch = el.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
      const ulMatch = el.match(/<ul[^>]*>([\s\S]*?)<\/ul>/i);
      const bqMatch = el.match(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/i);

      if (h2Match || h3Match) {
        const rawTitle = h2Match ? h2Match[1] : h3Match![1];
        const titleText = rawTitle.replace(/<[^>]*>/g, "").trim();
        const sectionId = `sec-${toc.length + 1}`;
        toc.push({ id: sectionId, title: titleText });

        contentBlocks.push({
          type: "heading2",
          content: titleText,
        });
      } else if (ulMatch) {
        const liMatches = ulMatch[1].match(/<li[^>]*>([\s\S]*?)<\/li>/gi) || [];
        const items = liMatches.map((li) => li.replace(/<[^>]*>/g, "").trim()).filter(Boolean);
        if (items.length > 0) {
          contentBlocks.push({
            type: "list",
            items,
          });
        }
      } else if (bqMatch) {
        const text = bqMatch[1].replace(/<[^>]*>/g, "").trim();
        if (text) {
          contentBlocks.push({
            type: "quote",
            content: text,
          });
        }
      } else if (pMatch) {
        const text = pMatch[1].replace(/<[^>]*>/g, "").trim();
        if (text) {
          contentBlocks.push({
            type: "paragraph",
            content: text,
          });
        }
      }
    });

    if (contentBlocks.length === 0) {
      const cleanText = rawContent.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      if (cleanText) {
        contentBlocks.push({ type: "paragraph", content: cleanText });
      }
    }
  } else {
    const paragraphs = rawContent.split(/\n\n+/).filter(Boolean);
    paragraphs.forEach((p) => {
      if (p.startsWith("# ") || p.startsWith("## ")) {
        const titleText = p.replace(/^#+\s*/, "").trim();
        const sectionId = `sec-${toc.length + 1}`;
        toc.push({ id: sectionId, title: titleText });
        contentBlocks.push({ type: "heading2", content: titleText });
      } else {
        contentBlocks.push({ type: "paragraph", content: p.trim() });
      }
    });
  }

  return { contentBlocks, toc };
}

/**
 * Convierte una fila de la tabla 'news' de Supabase al tipo Article.
 */
function mapSupabaseRowToArticle(row: any): Article {
  const formattedDate = row.published_at
    ? new Date(row.published_at).toLocaleDateString("es-PA", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Reciente";

  const rawContent = row.content || row.excerpt || "";
  const { contentBlocks, toc } = parseHtmlContentToBlocks(rawContent);

  if (contentBlocks.length === 0) {
    contentBlocks.push({
      type: "paragraph",
      content: rawContent || row.excerpt || row.title,
    });
  }

  return {
    id: row.id || row.slug,
    slug: row.slug,
    title: row.title,
    subtitle: row.excerpt || row.title,
    summary: row.excerpt || row.title,
    category: row.category || "Noticias Legales",
    date: formattedDate,
    isoDate: row.published_at || new Date().toISOString(),
    readTime: row.reading_time || "4 min read",
    imageUrl:
      row.featured_image ||
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=1200&auto=format&fit=crop",
    externalUrl: row.source === "Instagram" ? row.rss_link || undefined : undefined,
    source: row.source || undefined,
    author: {
      name: row.author || "EIP & Associates",
      role: "EIP & Associates",
    },
    featuredInHome: true,
    content: contentBlocks,
    toc,
  };
}

/**
 * Consulta Supabase para obtener las 4 noticias más recientes (Home).
 */
export async function getHomeNewsFromSupabase(): Promise<Article[]> {
  try {
    const { data, error } = await supabase
      .from("news")
      .select("*")
      .eq("status", "published")
      .eq("source", NEWS_SOURCE)
      .order("published_at", { ascending: false })
      .limit(4);

    if (!error && data && data.length > 0) {
      return data.map(mapSupabaseRowToArticle);
    }
    if (error) console.error("[news] Error al consultar noticias de portada:", error.message);
  } catch (err) {
    console.error("[news] No se pudo conectar a Supabase:", err);
  }

  return [];
}

/**
 * Consulta Supabase para obtener todas las noticias ordenadas por fecha.
 */
export async function getAllArticlesFromSupabase(): Promise<Article[]> {
  try {
    const { data, error } = await supabase
      .from("news")
      .select("*")
      .eq("status", "published")
      .eq("source", NEWS_SOURCE)
      .order("published_at", { ascending: false });

    if (!error && data && data.length > 0) {
      return data.map(mapSupabaseRowToArticle);
    }
    if (error) console.error("[news] Error al consultar noticias:", error.message);
  } catch (err) {
    console.error("[news] No se pudo conectar a Supabase:", err);
  }

  return [];
}

/**
 * Busca un artículo por su slug en Supabase.
 */
export async function getArticleBySlugFromSupabase(slug: string): Promise<Article | undefined> {
  try {
    const { data, error } = await supabase
      .from("news")
      .select("*")
      .eq("slug", slug)
      .eq("source", NEWS_SOURCE)
      .single();

    if (!error && data) {
      return mapSupabaseRowToArticle(data);
    }
    if (error && error.code !== "PGRST116") {
      console.error(`[news] Error al buscar el artículo ${slug}:`, error.message);
    }
  } catch (err) {
    console.error(`[news] No se pudo conectar a Supabase al buscar ${slug}:`, err);
  }

  return undefined;
}

/**
 * Obtiene artículos relacionados por categoría.
 */
export async function getRelatedArticlesFromSupabase(
  currentArticle: Article,
  limit: number = 3
): Promise<Article[]> {
  const allMapped = await getAllArticlesFromSupabase();
  const filtered = allMapped.filter((a) => a.slug !== currentArticle.slug);
  const sameCat = filtered.filter((a) => a.category === currentArticle.category);

  if (sameCat.length >= limit) return sameCat.slice(0, limit);

  const result = [...sameCat];
  for (const art of filtered) {
    if (!result.some((r) => r.slug === art.slug)) {
      result.push(art);
    }
    if (result.length >= limit) break;
  }
  return result.slice(0, limit);
}

/**
 * Obtiene artículo anterior y siguiente.
 */
export async function getPrevNextArticlesFromSupabase(currentArticle: Article): Promise<{
  prev: Article | null;
  next: Article | null;
}> {
  const all = await getAllArticlesFromSupabase();
  const index = all.findIndex((a) => a.slug === currentArticle.slug);
  if (index === -1) return { prev: null, next: null };

  const prev = index > 0 ? all[index - 1] : null;
  const next = index < all.length - 1 ? all[index + 1] : null;

  return { prev, next };
}

/**
 * Obtiene las categorías únicas disponibles.
 */
export async function getNewsCategoriesFromSupabase(): Promise<string[]> {
  const all = await getAllArticlesFromSupabase();
  const categories = all.map((a) => a.category);
  return Array.from(new Set(categories));
}
