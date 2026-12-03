import { createAdminClient } from "@/lib/supabase/admin";

type InstagramMedia = {
  id: string;
  caption?: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
  timestamp: string;
};

type AdminClient = ReturnType<typeof createAdminClient>;

const GRAPH_API_VERSION = "v21.0";
const MEDIA_BUCKET = "instagram-media";
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Crea el bucket público de imágenes si todavía no existe. */
async function ensureMediaBucket(supabase: AdminClient) {
  const { data, error } = await supabase.storage.getBucket(MEDIA_BUCKET);
  if (data) return;
  if (error && !/not found/i.test(error.message)) {
    throw new Error(`No se pudo consultar el bucket ${MEDIA_BUCKET}: ${error.message}`);
  }
  const { error: createError } = await supabase.storage.createBucket(MEDIA_BUCKET, {
    public: true,
    fileSizeLimit: MAX_IMAGE_BYTES,
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
  });
  if (createError && !/already exists/i.test(createError.message)) {
    throw new Error(`No se pudo crear el bucket ${MEDIA_BUCKET}: ${createError.message}`);
  }
}

/**
 * Copia la imagen del CDN de Instagram (URL firmada que caduca) a Supabase Storage
 * y devuelve la URL pública permanente. Si ya existe, no la vuelve a descargar.
 */
async function mirrorImage(supabase: AdminClient, mediaId: string, sourceUrl: string, existing: Set<string>) {
  const path = `${mediaId}.jpg`;
  const publicUrl = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
  if (existing.has(path)) return publicUrl;

  const response = await fetch(sourceUrl, { cache: "no-store" });
  if (!response.ok) throw new Error(`Descarga de imagen ${mediaId} respondió ${response.status}`);
  const contentType = response.headers.get("content-type")?.split(";")[0] ?? "image/jpeg";
  const body = await response.arrayBuffer();
  if (body.byteLength > MAX_IMAGE_BYTES) throw new Error(`Imagen ${mediaId} supera el tamaño máximo`);

  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, body, { contentType, upsert: true, cacheControl: "31536000" });
  if (error) throw new Error(`No se pudo subir la imagen ${mediaId}: ${error.message}`);
  return publicUrl;
}

async function listStoredImages(supabase: AdminClient) {
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).list("", { limit: 1000 });
  if (error) throw new Error(`No se pudo listar el bucket ${MEDIA_BUCKET}: ${error.message}`);
  return new Set((data ?? []).map((file) => file.name));
}

export async function syncInstagramMedia() {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  const userId = process.env.INSTAGRAM_USER_ID;
  if (!token || !userId) throw new Error("Faltan INSTAGRAM_ACCESS_TOKEN o INSTAGRAM_USER_ID en el servidor.");

  const fields = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp";
  const url = new URL(`https://graph.facebook.com/${GRAPH_API_VERSION}/${encodeURIComponent(userId)}/media`);
  url.searchParams.set("fields", fields);
  url.searchParams.set("limit", "50");
  url.searchParams.set("access_token", token);

  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Instagram Graph API respondió ${response.status}: ${await response.text()}`);
  const payload = (await response.json()) as { data?: InstagramMedia[] };
  const media = payload.data ?? [];

  const supabase = createAdminClient();
  await ensureMediaBucket(supabase);
  const stored = await listStoredImages(supabase);

  let imageErrors = 0;
  const rows = [];
  for (const item of media) {
    const caption = item.caption?.trim() || "Instagram publication";
    const sourceImage = item.media_type === "VIDEO" ? item.thumbnail_url : item.media_url;

    let featuredImage: string | null = null;
    if (sourceImage) {
      try {
        featuredImage = await mirrorImage(supabase, item.id, sourceImage, stored);
      } catch (error) {
        imageErrors++;
        console.error(`[Instagram sync] No se pudo copiar la imagen de ${item.id}:`, error);
      }
    }

    rows.push({
      guid: `instagram:${item.id}`,
      slug: `instagram-${item.id}`,
      title: caption.slice(0, 180),
      excerpt: caption,
      content: caption,
      featured_image: featuredImage,
      category: "Instagram",
      author: "EIP & Associates",
      reading_time: item.media_type,
      status: "published",
      published_at: item.timestamp,
      rss_link: item.permalink,
      source: "Instagram",
    });
  }

  if (rows.length) {
    const { error } = await supabase.from("news").upsert(rows, { onConflict: "guid", ignoreDuplicates: false });
    if (error) throw new Error(`No se pudieron guardar publicaciones de Instagram: ${error.message}`);
  }
  return { success: true, synced: rows.length, imageErrors };
}
