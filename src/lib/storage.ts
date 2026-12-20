/** Public URL of a file in the public-assets bucket (safe on client and server). */
export function publicAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base}/storage/v1/object/public/public-assets/${path.split("/").map(encodeURIComponent).join("/")}`;
}
