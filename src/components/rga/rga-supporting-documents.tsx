import { dateLabel } from "@/lib/formatters";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function RgaSupportingDocuments({ rgaId }: { rgaId: string }) {
  const supabase = createSupabaseAdminClient();
  const { data: documents, error } = await supabase
    .from("attachment")
    .select("id, original_file_name, content_type, storage_bucket, storage_path, uploaded_at")
    .eq("entity_type", "rga")
    .eq("entity_id", rgaId)
    .eq("is_active", true)
    .order("uploaded_at");
  if (error) throw new Error(error.message);

  const documentLinks = await Promise.all(
    (documents ?? []).map(async (document) => {
      const { data } = await supabase.storage
        .from(document.storage_bucket)
        .createSignedUrl(document.storage_path, 3600);
      return { ...document, signedUrl: data?.signedUrl ?? null };
    }),
  );

  return (
    <section className="data-section">
      <div className="section-title">
        <h3>Supporting Documents</h3>
        <span className="section-count">{documentLinks.length}</span>
      </div>
      {documentLinks.length === 0 ? (
        <p className="empty-state">No supporting documents were attached.</p>
      ) : (
        <ul className="rga-document-list">
          {documentLinks.map((document) => (
            <li key={document.id}>
              <span>{document.original_file_name}</span>
              <span>{document.content_type || "File"} | {dateLabel(document.uploaded_at)}</span>
              {document.signedUrl ? (
                <a className="table-link" href={document.signedUrl} rel="noreferrer" target="_blank">Download</a>
              ) : <span>Unavailable</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
