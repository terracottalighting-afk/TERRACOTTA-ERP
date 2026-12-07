"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { BRAND_ASSET_BUCKET, readSignInAppearance, SIGN_IN_APPEARANCE_KEY, SIGN_IN_ARTWORK_PREFIX, signInArtworkUrl } from "@/lib/sign-in-appearance";
import { loadStaffIdentity } from "@/lib/staff-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type SignInAppearanceResult =
  | { error: string }
  | { notice: string; artworkUrl: string | null; revision: string };

export async function saveSignInAppearance(form: FormData): Promise<SignInAppearanceResult> {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.staff.last_login_at || !identity.isAdmin || identity.needsMfa) {
    return { error: "Sign in as a System Admin and verify MFA to change sign-in artwork." };
  }

  const operation = form.get("operation");
  const revision = form.get("revision");
  const upload = form.get("chandelier_artwork");
  if (typeof revision !== "string" || (operation !== "upload" && operation !== "remove")) {
    return { error: "Choose artwork to upload or mark the saved artwork for removal." };
  }

  const db = createSupabaseAdminClient();
  const current = await readSignInAppearance(db);
  if (current.error) return { error: "Could not read the saved artwork. Try again." };
  const staleMessage = "Another change was saved. Reload this page before editing the artwork again.";
  if ((current.revision ?? "") !== revision) return { error: staleMessage };

  const assets = db.storage.from(BRAND_ASSET_BUCKET);
  let path: string | null = null;
  if (operation === "upload") {
    if (!(upload instanceof File) || !upload.size || upload.size > 10 * 1024 * 1024 || !["image/png", "image/webp"].includes(upload.type)) {
      return { error: "Choose a transparent PNG or WebP image no larger than 10 MB." };
    }

    let image: Buffer;
    try {
      const artwork = sharp(Buffer.from(await upload.arrayBuffer()), { limitInputPixels: 16_000_000, failOn: "warning" });
      const info = await artwork.metadata();
      if ((info.format !== "png" && info.format !== "webp") || (info.pages ?? 1) > 1 || !info.hasAlpha) {
        return { error: "Choose a static PNG or WebP image with a transparent background." };
      }
      const stats = await artwork.stats();
      if (stats.isOpaque || stats.channels.at(-1)?.max === 0) {
        return { error: "The artwork must contain visible artwork and a transparent background." };
      }
      image = await artwork.resize({ width: 1200, height: 600, fit: "inside", withoutEnlargement: true }).webp({ lossless: true }).toBuffer();
    } catch {
      return { error: "The artwork could not be read. Choose a valid PNG or WebP image under 16 megapixels." };
    }

    path = `${SIGN_IN_ARTWORK_PREFIX}${crypto.randomUUID()}.webp`;
    const { error } = await assets.upload(path, image, { contentType: "image/webp", upsert: false });
    if (error) return { error: "Could not upload the artwork. Try again." };
  }

  const updatedAt = new Date(Math.max(Date.now(), current.revision ? Date.parse(current.revision) + 1 : 0)).toISOString();
  const changes = { setting_value: { artworkPath: path }, updated_at: updatedAt, updated_by_user_id: identity.staff.id };
  const write = current.revision
    ? db.from("system_setting").update(changes).eq("setting_key", SIGN_IN_APPEARANCE_KEY).eq("updated_at", current.revision)
    : db.from("system_setting").insert({ ...changes, category: "general", setting_key: SIGN_IN_APPEARANCE_KEY,
        setting_label: "Sign-in Appearance", value_type: "json", validation_json: { type: "object" },
        default_value_json: { artworkPath: null }, created_by_user_id: identity.staff.id });
  const { data, error } = await write.select("updated_at").maybeSingle();
  let savedRevision = data?.updated_at ?? updatedAt;
  if (error || !data) {
    const latest = await readSignInAppearance(db);
    if (path && !latest.error && latest.path !== path) await assets.remove([path]);
    // Confirm an ambiguous write before removing the previous asset.
    if (latest.error || !latest.revision || latest.path !== path || latest.revision === current.revision) {
      return { error: !error || error.code === "23505" ? staleMessage : "Could not save the artwork setting. Try again." };
    }
    savedRevision = latest.revision;
  }

  if (current.path) await assets.remove([current.path]);
  revalidatePath("/");
  revalidatePath("/sign-in");
  return { notice: path ? "Sign-in artwork saved." : "Sign-in artwork removed.", artworkUrl: signInArtworkUrl(db, path), revision: savedRevision };
}
