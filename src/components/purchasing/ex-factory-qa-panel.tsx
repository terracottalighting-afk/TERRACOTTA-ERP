import Link from "next/link";
import { openVendorQaReportAction } from "@/app/inspection-reports/actions";
import type { ReactNode } from "react";
import { ProductSaveButton } from "@/components/products/product-save-button";
import { StatusBadge } from "@/components/ui";
import type { FactoryInspectionRound } from "@/lib/factory-inspection-rounds";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import { inspectionFinalizationIssues } from "@/lib/inspection-finalization";
import { failureNeedsPhoto, type InspectionPlan } from "@/lib/inspection-requirements";
import { hasInspectionCorrection, inspectionAreaRecordingProgress, inspectionPointIssue, inspectionProductResultLabel, inspectionProductSummary } from "@/lib/purchasing";
import { withPurchasingReturn } from "@/lib/purchasing-navigation";
import { inspectionAreaProgressLabels, InspectionPointCounts } from "./inspection-point-summary";
import { QaInspectionWorkspace } from "./qa-inspection-workspace";
import { QaProductPicker } from "./qa-product-picker";

type QaPoint = { id: string; area_id: string; point_name: string; expected_result: string | null; sort_order: number; is_active?: boolean };
type QaArea = { id: string; area_name: string; sort_order: number; points: QaPoint[] };
type QaResult = FactoryInspectionRound;
type QaImage = { id: string; factory_inspection_line_id: string; display_name: string | null; original_file_name: string; uploaded_at: string; signed_url: string | null };
export type QaWorkspace = {
  areas: QaArea[];
  images: QaImage[];
  inspection: { id: string; inspection_number: string; inspection_status: string } | null;
  productDetails: { lineId: string; sampledQuantity: number | null; inspectionDate: string | null }[];
  productLineIds: string[];
  results: QaResult[];
  plans?: Record<string, InspectionPlan>;
  actors?: Record<string, string>;
  finalized?: Record<string, { date: string; actor?: string }>;
  finalizationAvailable?: boolean;
  canReadReports?: boolean;
  canEditQa?: boolean;
  hasQaActor?: boolean;
  correctionsAvailable: boolean;
  samplingSetupMissing: boolean;
  setupMissing: boolean;
};

type QaAction = (formData: FormData) => Promise<void>;
type QaLine = { id: string; sku: string; name: string; quantity_ordered: number; production_status: string };

type QaPanelProps = {
  purchasingOrigin?: string;
  addProductAction: QaAction;
  addingProduct?: boolean;
  lines: QaLine[];
  orderId: string;
  orderClosed: boolean;
  qa: QaWorkspace;
  saveProductDetailsAction: QaAction;
  saveResultAction: QaAction;
  finalizeAction: QaAction;
  selectedLineId?: string;
  uploadImageAction: QaAction;
};

export function ExFactoryQaPanel({ purchasingOrigin, addProductAction, addingProduct, lines, orderId, orderClosed, qa, saveProductDetailsAction, saveResultAction, finalizeAction, selectedLineId, uploadImageAction }: QaPanelProps) {
  const { areas, correctionsAvailable, images, inspection, productDetails, productLineIds, results, samplingSetupMissing, setupMissing, finalizationAvailable, canEditQa, hasQaActor, actors = {} } = qa;

  const qaLines = lines.filter((line) => productLineIds.includes(line.id));
  const availableLines = lines.filter((line) => !productLineIds.includes(line.id) && line.production_status !== "cancelled");
  const selectedLine = qaLines.find((line) => line.id === selectedLineId) ?? qaLines[0] ?? null;
  const selectedProductDetails = productDetails.find((product) => product.lineId === selectedLine?.id);
  const plan = selectedLine ? qa.plans?.[selectedLine.id] : undefined;
  const finalized = selectedLine ? qa.finalized?.[selectedLine.id] : undefined;
  const baseHref = withPurchasingReturn(`/?module=vendor-purchase-order&purchase_order=${orderId}&po_tab=ex_factory_qa`, purchasingOrigin);
  const canEditRounds = Boolean(canEditQa && correctionsAvailable && !finalized);

  const addProductButton = canEditQa && availableLines.length && !addingProduct
    ? <Link className="primary-action qa-add-product-button" href={`${baseHref}&qa_add=1`}>Add a Product</Link>
    : <button className="primary-action qa-add-product-button" disabled title={addingProduct ? "Product picker is open" : "All eligible PO SKUs have been added for inspection"} type="button">Add a Product</button>;
  if (setupMissing) return <article className="data-section" role="tabpanel"><div className="section-title"><h3>Ex-Factory QA</h3><button className="primary-action qa-add-product-button" disabled type="button">Add a Product</button></div><p className="form-alert">Run the Ex-Factory QA SQL migrations, including 202610140004_factory_inspection_rounds.sql, to enable inspection rounds.</p></article>;
  if (!lines.length) return <article className="data-section" role="tabpanel"><div className="section-title"><h3>Ex-Factory QA</h3>{addProductButton}</div><p className="fieldset-note">Add products to this purchase order before recording inspections.</p></article>;

  const selectedResults = results.filter((result) => result.vendor_purchase_order_line_id === selectedLine?.id);
  const visiblePointIds = new Set(areas.flatMap((area) => area.points.map((point) => point.id)));
  const legacyRounds = selectedResults.filter((round) => !round.inspection_point_id || !visiblePointIds.has(round.inspection_point_id));
  const hasInspectionDetails = areas.length > 0 || legacyRounds.length > 0;
  const roundsFor = (pointId: string) => selectedResults.filter((result) => result.inspection_point_id === pointId).sort((a, b) => a.round_number - b.round_number);
  const issues = areas.flatMap((area) => area.points.flatMap((point) => {
    const issue = inspectionPointIssue(roundsFor(point.id));
    return issue && !issue.resolved ? [{ area, point, issue }] : [];
  }));
  const imagesFor = (round: QaResult | undefined) => images.filter((image) => image.factory_inspection_line_id === round?.id);
  const areaSummaries = areas.map((area) => {
    const visiblePoints = area.points.filter((point) => point.is_active !== false || roundsFor(point.id).length > 0);
    const progress = inspectionAreaRecordingProgress(visiblePoints.map((point) => point.id), selectedResults, plan);
    return {
      area: { ...area, points: visiblePoints },
      ...progress,
    };
  }).filter(({ area }) => area.points.length > 0);
  const sampledQuantity = selectedProductDetails?.sampledQuantity ?? null;
  const productSummary = inspectionProductSummary(areaSummaries.map(({ summary }) => summary), sampledQuantity);
  const readiness = inspectionFinalizationIssues(plan ?? {}, selectedResults, sampledQuantity, images.map((image) => image.factory_inspection_line_id));
  const productResult = inspectionProductResultLabel(productSummary, readiness, Boolean(finalized));
  return <QaInspectionWorkspace key={selectedLine?.id ?? orderId} draftScope={`${orderId}.${selectedLine?.id ?? "po"}`}>
    <div className="section-title qa-inspection-heading">
      <div><h3>Ex-Factory QA</h3><p>{inspection ? inspection.inspection_number : "Inspection results have not been started."}</p></div>
      <div className="qa-inspection-heading-actions">
        {qa.canReadReports!==false&&<><nav aria-label="Purchase order reports" className="qa-report-links">
          <div><Link className="text-action" href={`/inspection-reports/${orderId}/overall`}>Overall Inspection Report</Link><small>Internal PO-wide inspection progress</small></div>
        </nav>
        <form action={openVendorQaReportAction}>
          <input name="purchase_order_id" type="hidden" value={orderId} />
          <input name="purchasing_return" type="hidden" value={purchasingOrigin ?? ""} />
          <input name="qa_line" type="hidden" value={selectedLine?.id ?? ""} />
          <ProductSaveButton label="Export QA Report" pendingLabel="Preparing report..." secondary />
        </form></>}
        {canEditQa ? <>{addProductButton}{addingProduct ? <Link className="text-action" href={baseHref}>Cancel</Link> : null}</> : null}
      </div>
    </div>
    {!canEditQa ? <div className="qa-summary-card"><p>Editing inspections requires the Edit Factory QA permission.</p></div> : null}
    {canEditQa && addingProduct ? <QaProductPicker action={addProductAction} lines={availableLines} orderId={orderId} /> : null}
    {!qaLines.length ? <p className="fieldset-note">No products have been added for inspection yet.</p> : null}
    {!areas.length ? <p className="fieldset-note">No active QA inspection areas have been configured in Admin Settings.</p> : null}
    {selectedLine ? <>
    <section aria-label="Purchase order SKU inspections" className="tab-strip tab-strip--nested qa-sku-tabs" role="tablist">{qaLines.map((line) => <Link aria-current={selectedLine?.id === line.id ? "page" : undefined} href={`${baseHref}&qa_line=${line.id}`} key={line.id} role="tab">{line.sku}</Link>)}</section>
    <section className="qa-summary-card" aria-label="Product inspection summary" id="qa-product-summary" tabIndex={-1}>
      <header className="qa-product-summary-header">
        <div>
          <div className="qa-selected-sku"><strong>{selectedLine.sku}</strong><span>{selectedLine.name}</span><span>{numberFormatter.format(selectedLine.quantity_ordered)} units ordered</span>{sampledQuantity === null ? <strong className="qa-sample-missing">Sample quantity not recorded</strong> : <span>{numberFormatter.format(sampledQuantity)} physical {sampledQuantity === 1 ? "unit" : "units"} sampled</span>}</div>
          <div className="qa-inspection-result">
            <strong className="inspection-report-result" data-result={productResult.startsWith("Failed") ? "failed" : productResult === "QA Pass" ? "pass" : undefined}>{productResult}</strong>
            <span><InspectionPointCounts summary={productSummary} /></span>
          </div>
        </div>
        {qa.canReadReports!==false&&<Link className="secondary-action secondary-action--light" href={{ pathname: `/inspection-reports/${orderId}/${selectedLine.id}`, query: purchasingOrigin ? { purchasing_return: purchasingOrigin } : undefined }}>View Item Inspection Report</Link>}
      </header>
      {issues.length ? <nav aria-label="Jump to failed inspection points" className="qa-issue-jumps"><span>Jump to failure</span>{issues.map(({ point, issue }) => <a className="table-link" href={`#qa-point-${point.id}`} key={point.id}>{issue.firstFailure.checkpoint_name || point.point_name}</a>)}</nav> : null}
      {canEditQa && hasInspectionDetails && !samplingSetupMissing && !finalized ? <details className="qa-sample-editor">
        <summary className="text-action">{sampledQuantity === null ? "Record sample details" : "Edit sample details"}</summary>
        <form action={saveProductDetailsAction} className="qa-sample-details" data-qa-draft>
          <input name="purchase_order_id" type="hidden" value={orderId} /><input name="purchase_order_line_id" type="hidden" value={selectedLine?.id} />
          <label>Physical Units Sampled<input defaultValue={sampledQuantity ?? ""} max={selectedLine?.quantity_ordered} min="1" name="sampled_quantity" required step="1" type="number" /></label>
          <label>Inspection Date<input defaultValue={selectedProductDetails?.inspectionDate ?? ""} name="inspection_date" required type="date" /></label>
          <ProductSaveButton label="Save Sample Details" />
        </form>
      </details> : null}
    </section>
    </> : null}
    {selectedLine && hasInspectionDetails ? <>
    <section className="qa-summary-card qa-finalization" id="qa-finalization" aria-labelledby="qa-finalization-heading">
      <div>
        <h3 id="qa-finalization-heading">Inspection finalization</h3>
        {finalized ? <p><strong>Finalized</strong> · {dateLabel(finalized.date)}{finalized.actor ? ` · ${finalized.actor}` : ""}</p> : readiness.blocked ? <ul>
          {readiness.missingSample ? <li>Record the physical sample quantity.</li> : null}
          {readiness.noChecklist ? <li>No applicable checklist has been configured.</li> : null}
          {readiness.pending.length ? <li>Complete {readiness.pending.length} required {readiness.pending.length === 1 ? "point" : "points"}.</li> : null}
          {readiness.unconfirmed.length ? <li>Verify the SKU specifications for {readiness.unconfirmed.length} unconfirmed {readiness.unconfirmed.length === 1 ? "point" : "points"}.{finalizationAvailable && hasQaActor && canEditQa ? " Unrecorded points can be marked Not applicable with a reason." : ""}</li> : null}
          {readiness.unresolved.length ? <li>Resolve {readiness.unresolved.length} failed {readiness.unresolved.length === 1 ? "point" : "points"} with a documented passing retest.</li> : null}
          {legacyRounds.some((round) => round.pass_fail_status === "fail") ? <li>Review the failed legacy rounds with no linked checklist point.</li> : null}
          {readiness.missingPhotos.map((round) => <li key={round.id}>Add a photo to {round.inspection_point_id ? <a className="table-link" href={qaRoundHref(round.inspection_point_id, round.round_number)}>{round.checkpoint_name} · Round {round.round_number}</a> : `${round.checkpoint_name} · Round ${round.round_number}`}.</li>)}
        </ul> : <p>All requirements for {selectedLine?.sku} are complete.</p>}
        {!finalized && !finalizationAvailable ? <p>Finalization is currently unavailable.</p> : null}
        {!finalized && finalizationAvailable && canEditQa && !hasQaActor ? <p>Finalization requires an identified ERP staff member.</p> : null}
      </div>
      {!finalized ? <form action={finalizeAction}>
        <input name="purchase_order_id" type="hidden" value={orderId} /><input name="purchase_order_line_id" type="hidden" value={selectedLine?.id} />
        <ProductSaveButton label="Finalize Inspection" pendingLabel="Finalizing..." disabled={readiness.blocked || !finalizationAvailable || !canEditQa || !hasQaActor} />
      </form> : null}
    </section>
    {legacyRounds.length ? <section className="qa-summary-card" aria-label="Legacy inspection records">
      <h3>Legacy inspection records</h3>
      <ul>{legacyRounds.map((round) => <li key={round.id}>
        <strong>{round.checkpoint_name}</strong> · Round {round.round_number} · {round.pass_fail_status === "na" ? "Pending" : round.pass_fail_status.replaceAll("_", " ")}
        <div>{round.actual_result ?? round.not_applicable_reason ?? "No result recorded"}</div>
        <QaEvidenceLinks images={imagesFor(round)} />
      </li>)}</ul>
    </section> : null}
    <section aria-labelledby="qa-issues-heading" className="data-section qa-issues">
      <div className="section-title"><h3 id="qa-issues-heading">Issues requiring action</h3><span>{issues.length}</span></div>
      {issues.length ? <>
        <p className="qa-issues-note">A failed point is resolved after its corrective action and responsible person are recorded and the retest passes.</p>
        <ul className="qa-issue-list">{issues.map(({ area, point, issue }) => {
          const { firstFailure, retest } = issue;
          const pointName = firstFailure.checkpoint_name || point.point_name;
          const evidence = imagesFor(firstFailure);
          const correctiveAction = retest?.corrective_action?.trim();
          const responsiblePerson = retest?.responsible_person?.trim();
          const retestHref = retest ? qaRoundHref(point.id, retest.round_number) : null;
          const correctionLabel = issue.correctionRecorded ? "Edit Correction" : "Record Correction";
          return <li className="qa-issue-card" key={point.id}>
            <header className="qa-issue-header">
              <div>
                <div className="qa-issue-area">{area.area_name}</div>
                <a className="table-link" href={qaRoundHref(point.id, firstFailure.round_number)}>{pointName}</a>
              </div>
              <StatusBadge tone={issue.passed ? "good" : "warn"} value={retest
                ? `Round ${retest.round_number} · ${issue.passed ? "Retest passed" : "Retest pending"}`
                : "No retest recorded"} />
            </header>
            <div className="qa-issue-body">
              <div>
                <div className="qa-issue-history">
                  <strong>Round {firstFailure.round_number} observation</strong>
                  <StatusBadge tone="danger" value="Fail" />
                </div>
                <p className="qa-issue-copy">{firstFailure.actual_result?.trim() || "No observation recorded"}</p>
                {evidence.length ? <details className="qa-issue-evidence">
                  <summary>{evidence.length} evidence {evidence.length === 1 ? "image" : "images"}</summary>
                  <QaEvidenceLinks images={evidence} />
                </details> : <p className="qa-issue-evidence">0 evidence images</p>}
              </div>
              <div>
                <strong>Correction &amp; responsibility</strong>
                {correctiveAction || responsiblePerson ? <dl className="qa-issue-correction">
                  <div><dt>Corrective action</dt><dd>{correctiveAction || "Action needed"}</dd></div>
                  <div><dt>Responsible person</dt><dd>{responsiblePerson || "Unassigned"}</dd></div>
                </dl> : <p className="qa-issue-copy">No corrective action or responsible person recorded.</p>}
                {canEditRounds && retestHref && canEditRetestCorrection(retest) ? <div className="qa-issue-actions">
                  <a aria-label={`${correctionLabel} for ${pointName}`} className="secondary-action secondary-action--light" href={`${retestHref}-correction`}>{correctionLabel}</a>
                  {canRecordRetest(retest) ? <a aria-label={`Record Retest for ${pointName}`} className="secondary-action secondary-action--light" href={`${retestHref}-observation`}>Record Retest</a> : null}
                </div> : null}
              </div>
            </div>
          </li>;
        })}</ul>
      </> : <p className="qa-issues-note">No unresolved inspection failures.</p>}
    </section>
    {!correctionsAvailable ? <p className="form-alert">This database is missing the QA correction setup. Contact your ERP administrator to enable correction and retest recording.</p> : null}
    {orderClosed && canEditRounds ? <p className="fieldset-note">Staff can document corrections and retests after the PO closes. Saved inspection rounds and loading records remain in the history.</p> : null}
    <section aria-labelledby="qa-areas-title" className="qa-inspection-areas">
      <h3 id="qa-areas-title">Inspection areas</h3>
      <p className="qa-checklist-guidance">A failure needs an observation. Photos are required for failed Carton Drop Tests, Internal Packaging Secure checks, and rounds marked photo-required. Use Not applicable only when the approved SKU specification supports it.</p>
      {areaSummaries.map(({ area, ...progress }) => {
        const { summary, status } = progress;
        const { initial, followUp } = inspectionAreaProgressLabels(progress);
        const passed = status === "Passed";
        return <details className="qa-inspection-area" id={`qa-area-${area.id}`} key={area.id} open={summary.inspected > 0 && !passed}>
        <summary className="qa-area-title">
          <strong>{area.area_name}</strong>
          <span className="qa-area-progress">{[initial, ...followUp].join(" · ")}</span>
          <StatusBadge tone={summary.failed ? "danger" : passed ? "good" : "neutral"} value={status} />
        </summary>
        {area.points.length ? <div className="qa-inspection-records" role="table" aria-label={`${area.area_name} inspection points`}>
          <div className="qa-inspection-record qa-inspection-columns" role="row">{["Inspection point", "Observation", "Round", "Result", "Evidence", "Save"].map((label) => <span key={label} role="columnheader">{label}</span>)}</div>
          {area.points.flatMap((point) => {
            const rounds = roundsFor(point.id);
            const issue = inspectionPointIssue(rounds);
            return (rounds.length ? rounds : [null]).map((result, index) => {
              const roundNumber = result?.round_number ?? 1;
              const current = index >= rounds.length - 1;
              const completed = Boolean(result && result.pass_fail_status !== "na");
              const requirement = plan?.[point.id];
              const excluded = !issue && (requirement?.status === "excluded" || point.is_active === false);
              const unconfirmed = !issue && requirement?.status === "unconfirmed";
              const hasCorrection = hasInspectionCorrection(result ?? undefined);
              const correctionEditable = canEditRounds && current && canEditRetestCorrection(result);
              const canRecordNa = Boolean(canEditQa && hasQaActor && finalizationAvailable && roundNumber === 1 && !excluded && point.is_active !== false);
              const canRecord = canEditRounds && current && !completed && !excluded && (unconfirmed ? canRecordNa : (roundNumber === 1 && point.is_active !== false) || canRecordRetest(result));
              const roundImages = imagesFor(result ?? undefined);
              const photoRequired = result?.pass_fail_status === "fail" && failureNeedsPhoto(result);
              const formId = `qa-result-${selectedLine?.id}-${point.id}-${roundNumber}`;
              const roundFields = <><input name="purchase_order_id" type="hidden" value={orderId} /><input name="purchase_order_line_id" type="hidden" value={selectedLine?.id} /><input name="inspection_point_id" type="hidden" value={point.id} /><input name="round_number" type="hidden" value={roundNumber} /></>;
              return <div className="qa-inspection-record" role="row" data-result={result?.pass_fail_status === "fail" ? "fail" : undefined} id={qaRoundHref(point.id, roundNumber).slice(1)} tabIndex={-1} key={`${point.id}-${roundNumber}`}>
                <QaRoundCell label="Inspection point"><strong>{result?.checkpoint_name ?? point.point_name}</strong><div className="qa-expected-result">{(result ? result.expected_result : point.expected_result) || "Not set"}</div></QaRoundCell>
                <QaRoundCell label="Observation">
                  {canRecord ? <textarea form={formId} id={`${qaRoundHref(point.id, roundNumber).slice(1)}-observation`} aria-label={`Observed result for ${point.point_name}, round ${roundNumber}`} placeholder={canRecordNa ? "Observation or reason for Not applicable" : "Observation"} defaultValue={result?.actual_result ?? ""} name="actual_result" required /> : <div className="qa-readonly-result">{result?.not_applicable_reason || result?.actual_result || requirement?.reason || "No result recorded"}</div>}
                  {canRecord && unconfirmed ? <p className="qa-point-status">{requirement?.reason}</p> : null}
                  {result?.recorded_at ? <p className="qa-point-status" title={result.recorded_at}>Recorded {dateLabel(result.recorded_at)}{result.recorded_by_user_id ? ` by ${actors[result.recorded_by_user_id] ?? "ERP staff"}` : ""}</p> : null}
                  {hasCorrection && result ? <dl className="qa-correction-facts"><div><dt>Corrective action</dt><dd>{result.corrective_action}</dd></div><div><dt>Responsible person</dt><dd>{result.responsible_person}</dd></div></dl> : null}
                  {correctionEditable ? <details className="qa-correction-editor"><summary className="text-action" id={`${qaRoundHref(point.id, roundNumber).slice(1)}-correction`}>{hasCorrection ? "Edit Correction" : "Record Correction"}</summary><form action={saveResultAction} data-qa-draft>
                    {roundFields}<input name="intent" type="hidden" value="correction" />
                    <label>Corrective action<textarea name="corrective_action" maxLength={2000} required defaultValue={result?.corrective_action ?? ""} /></label>
                    <label>Responsible person<input name="responsible_person" maxLength={200} required defaultValue={result?.responsible_person ?? ""} /></label>
                    <ProductSaveButton label="Save Correction" secondary />
                  </form></details> : null}
                </QaRoundCell>
                <QaRoundCell label="Round">{roundNumber > 1 ? `Retest — Round ${roundNumber}` : "Round 1"}</QaRoundCell>
                <QaRoundCell label="Result">
                  {result?.pass_fail_status === "fail" ? <strong className="qa-historical-fail">Fail</strong> : result?.pass_fail_status === "pass" ? <strong>{roundNumber > 1 ? "Retest passed" : "Pass"}</strong> : <strong>{(result?.pass_fail_status === "not_applicable" && result.not_applicable_reason?.trim()) || excluded ? "Not applicable" : unconfirmed ? "Applicability unconfirmed" : "Pending"}</strong>}
                  {current && issue ? <div className="qa-point-status">{issue.status}</div> : null}
                  {correctionEditable && !completed && !hasCorrection ? <p className="qa-point-status">Save the correction and responsible person to enable the retest result.</p> : null}
                  {canRecord ? <select aria-label={`Result for ${point.point_name}, round ${roundNumber}`} defaultValue="" form={formId} name="pass_fail_status" required><option disabled value="">Select result</option>{!unconfirmed ? <><option value="pass">Pass</option><option value="fail">Fail</option></> : null}{canRecordNa ? <option value="not_applicable">Not applicable</option> : null}</select> : null}
                </QaRoundCell>
                <QaRoundCell label="Evidence"><span className="qa-evidence-status">{roundImages.length} {roundImages.length === 1 ? "image" : "images"} uploaded</span>
                  {photoRequired && !roundImages.length ? <strong className="qa-sample-missing">Photo required</strong> : null}
                  {roundImages.length ? <QaEvidenceLinks images={roundImages} /> : null}
                  {canEditQa && (result || (canEditRounds && current && !excluded && !unconfirmed)) ? <details className="qa-image-upload"><summary className="text-action">Add image</summary><form action={uploadImageAction} data-qa-draft>
                  {roundFields}<input accept="image/*" aria-label={`Image for ${point.point_name}, round ${roundNumber}`} name="inspection_image" required type="file" /><input name="display_name" aria-label="Image note" placeholder="Image note (optional)" /><ProductSaveButton label="Upload image" pendingLabel="Uploading..." secondary />
                </form></details> : null}</QaRoundCell>
                <QaRoundCell label="Save">
                  {canRecord ? <form action={saveResultAction} id={formId} data-qa-draft className="qa-round-save">
                    {roundFields}<ProductSaveButton label={roundNumber > 1 ? "Save Retest" : "Save Result"} />
                    <span className="qa-draft-state" id={`${formId}-state`} role="status">Not saved</span>
                  </form> : <span className={completed ? "qa-saved-state" : "qa-draft-state"}>{completed ? "Saved" : excluded ? "Excluded by SKU spec" : "Not saved"}</span>}
                </QaRoundCell>
              </div>;
            });
          })}
        </div> : <p className="qa-issues-note">This area has no inspection points.</p>}
      </details>;
      })}
    </section>
    </> : null}
  </QaInspectionWorkspace>;
}

function qaRoundHref(pointId: string, roundNumber: number) {
  return `#qa-point-${pointId}${roundNumber === 1 ? "" : `-round-${roundNumber}`}`;
}

function canEditRetestCorrection(round: QaResult | null | undefined) {
  return Boolean(round && round.round_number > 1 &&
    (round.pass_fail_status === "na" || (round.pass_fail_status === "pass" && !hasInspectionCorrection(round))));
}

function canRecordRetest(round: QaResult | null | undefined) {
  return Boolean(round && round.round_number > 1 && round.pass_fail_status === "na" && hasInspectionCorrection(round));
}

function QaRoundCell({ label, children }: { label: string; children: ReactNode }) {
  return <div className="qa-round-cell" role="cell"><span className="qa-round-cell-label" aria-hidden="true">{label}</span>{children}</div>;
}

function QaEvidenceLinks({ images }: { images: QaImage[] }) {
  return images.length ? <span className="qa-image-links">{images.map((image) => image.signed_url
    ? <a className="text-action" href={image.signed_url} key={image.id} rel="noreferrer" target="_blank">{image.display_name || image.original_file_name}</a>
    : <span key={image.id}>{image.display_name || image.original_file_name}</span>)}</span> : <span className="fieldset-note">No images</span>;
}
