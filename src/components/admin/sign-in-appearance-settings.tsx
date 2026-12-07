"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { SignInBrandPanel } from "@/app/sign-in/brand-panel";
import type { SignInBrandLogo } from "@/app/sign-in/brand-logos";
import { saveSignInAppearance, type SignInAppearanceResult } from "./sign-in-appearance-actions";

type ArtworkDraft = { file: File; url: string } | "remove" | null;

export function SignInAppearanceSettings({ artworkUrl, revision, logos }: {
  artworkUrl: string | null;
  revision: string | null;
  logos: SignInBrandLogo[];
}) {
  const [saved, setSaved] = useState({ artworkUrl, revision });
  const [draft, setDraft] = useState<ArtworkDraft>(null);
  const [selectionError, setSelectionError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const fileDraft = draft && draft !== "remove" ? draft : null;

  useEffect(() => {
    if (fileDraft) return () => URL.revokeObjectURL(fileDraft.url);
  }, [fileDraft]);

  const [result, submit, pending] = useActionState(async (_previous: SignInAppearanceResult | null, form: FormData) => {
    if (!draft || selectionError) return null;
    form.set("revision", saved.revision ?? "");
    form.set("operation", draft === "remove" ? "remove" : "upload");
    if (fileDraft) form.set("chandelier_artwork", fileDraft.file);
    const response = await saveSignInAppearance(form);
    if ("notice" in response) {
      setSaved({ artworkUrl: response.artworkUrl, revision: response.revision });
      setDraft(null);
    }
    return response;
  }, null);

  function discardChanges() {
    if (input.current) input.current.value = "";
    setDraft(null);
    setSelectionError("");
  }

  return (
    <article className="data-section staff-directory">
      <header className="section-title"><h2>Sign-in Appearance</h2></header>
      <div className="sign-in-settings">
        <section aria-labelledby="chandelier-artwork-heading">
          <h3 id="chandelier-artwork-heading">Chandelier Artwork</h3>
          <p id="chandelier-artwork-hint" className="fieldset-note">Transparent PNG or WebP, up to 10 MB and 16 megapixels.</p>
          <form action={submit} className="sign-in-artwork-form">
            <label htmlFor="chandelier-artwork-file">{saved.artworkUrl ? "Replace artwork" : "Upload artwork"}</label>
            <input
              id="chandelier-artwork-file"
              ref={input}
              aria-describedby="chandelier-artwork-hint"
              type="file"
              accept="image/png,image/webp"
              disabled={pending}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                if (!file.size || file.size > 10 * 1024 * 1024 || !["image/png", "image/webp"].includes(file.type)) {
                  setDraft(null);
                  setSelectionError("Choose a transparent PNG or WebP image no larger than 10 MB.");
                  return;
                }
                setSelectionError("");
                setDraft({ file, url: URL.createObjectURL(file) });
              }}
            />
            {fileDraft ? <p className="fieldset-note">Selected: {fileDraft.file.name}</p> : null}
            {draft === "remove" ? <p className="fieldset-note">Artwork will be removed when you save.</p> : null}
            <div className="form-actions">
              <button className="primary-action" disabled={pending || !draft} type="submit">{pending ? "Saving…" : "Save"}</button>
              {saved.artworkUrl && draft !== "remove" ? <button className="secondary-action" disabled={pending} type="button" onClick={() => { discardChanges(); setDraft("remove"); }}>Remove artwork</button> : null}
              {draft || selectionError ? <button className="secondary-action" disabled={pending} type="button" onClick={discardChanges}>Discard changes</button> : null}
            </div>
            {selectionError || (result && "error" in result) ? <p className="form-error" role="alert">{selectionError || (result && "error" in result ? result.error : "")}</p> : null}
            {!draft && result && "notice" in result ? <p role="status">{result.notice}</p> : null}
          </form>
        </section>
        <section className="sign-in-artwork-preview" aria-labelledby="sign-in-preview-heading">
          <h3 id="sign-in-preview-heading">Sign-in preview</h3>
          <SignInBrandPanel artworkUrl={draft === "remove" ? null : fileDraft?.url ?? saved.artworkUrl} logos={logos} />
        </section>
      </div>
    </article>
  );
}
