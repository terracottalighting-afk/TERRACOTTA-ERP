import Link from "next/link";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";

type FormAction = (formData: FormData) => Promise<void>;

type InspectionPoint = {
  area_id: string;
  expected_result: string | null;
  id: string;
  is_active: boolean;
  point_name: string;
  sort_order: number;
};

type InspectionArea = {
  area_name: string;
  id: string;
  is_active: boolean;
  sort_order: number;
};

export function ExFactoryQaSettingsManager({ areas, deactivateAction, error, points, saveAreaAction, savePointAction, selectedAreaId }: { areas: InspectionArea[]; deactivateAction: FormAction; error?: string; points: InspectionPoint[]; saveAreaAction: FormAction; savePointAction: FormAction; selectedAreaId?: string }) {
  const activeAreas = areas.filter((area) => area.is_active);
  const activePoints = points.filter((point) => point.is_active);
  const selectedArea = activeAreas.find((area) => area.id === selectedAreaId) ?? activeAreas[0];
  const selectedPoints = activePoints.filter((point) => point.area_id === selectedArea?.id);
  const nextPointOrder = Math.max(0, ...selectedPoints.map((point) => point.sort_order)) + 10;

  return <section className="product-settings-manager">
    <div className="section-title product-settings-title"><div><h3>Ex-Factory QA Configuration</h3><p className="fieldset-note">Configure inspection areas and the checkpoints shown for every purchase-order SKU.</p></div></div>
    {error ? <p className="form-error">{decodeURIComponent(error)}</p> : null}
    {activeAreas.length ? <nav aria-label="Inspection areas" className="tab-strip tab-strip--nested qa-area-tabs">
        {activeAreas.map((area) => <Link aria-current={selectedArea?.id === area.id ? "page" : undefined} href={`/?module=admin&admin_tab=ex_factory_qa&qa_area=${encodeURIComponent(area.id)}`} key={area.id}>{area.area_name}</Link>)}
      </nav> : null}
    <details className="qa-add-area"><summary className="text-action">Add Inspection Area</summary><form action={saveAreaAction} className="product-setting-editor"><fieldset><legend>Add Inspection Area</legend><div className="form-grid"><label>Inspection Area Name<input name="area_name" placeholder="Area name in Chinese and English" required /></label><label>Display Order<input defaultValue={activeAreas.length * 10 + 10} min="0" name="sort_order" required type="number" /></label></div></fieldset><div className="form-actions"><button className="primary-action" type="submit">Save Inspection Area</button></div></form></details>
    {selectedArea ? <section aria-label={selectedArea.area_name} className="qa-setting-area" key={selectedArea.id}>
        <div className="section-title"><h3>{selectedArea.area_name}</h3><div className="section-title-actions"><span>{selectedPoints.length} active {selectedPoints.length === 1 ? "point" : "points"}</span><details className="inline-editor"><summary className="text-action">Edit</summary><form action={saveAreaAction} className="compact-setting-form"><input name="inspection_area_id" type="hidden" value={selectedArea.id} /><label>Name<input defaultValue={selectedArea.area_name} name="area_name" required /></label><label>Order<input defaultValue={selectedArea.sort_order} min="0" name="sort_order" required type="number" /></label><button className="small-action" type="submit">Save Area</button></form></details><form action={deactivateAction} className="inline-form"><input name="configuration_type" type="hidden" value="area" /><input name="configuration_id" type="hidden" value={selectedArea.id} /><ConfirmRemoveButton confirmLabel="Confirm Deactivation" label="Deactivate" message={`This area is excluded when new inspection checklists are generated. Existing inspection results and its ${selectedPoints.length} active inspection points are retained.`} title={`Deactivate ${selectedArea.area_name}?`} variant="text" /></form></div></div>
        <div className="table-wrap"><table><thead><tr><th>Inspection Point</th><th>Expected Value or Result</th><th>Action</th></tr></thead><tbody>{selectedPoints.map((point) => <tr key={point.id}><td>{point.point_name}</td><td className="qa-expected-result">{point.expected_result || "Not set"}</td><td><details className="inline-editor"><summary className="text-action">Edit</summary><form action={savePointAction} className="compact-setting-form compact-setting-form--wide"><input name="inspection_point_id" type="hidden" value={point.id} /><input name="inspection_area_id" type="hidden" value={selectedArea.id} /><label>Name<input defaultValue={point.point_name} name="point_name" required /></label><label>Expected Value or Result<textarea defaultValue={point.expected_result ?? ""} name="expected_result" required /></label><label>Order<input defaultValue={point.sort_order} min="0" name="sort_order" required type="number" /></label><button className="small-action" type="submit">Save Point</button></form></details><form action={deactivateAction} className="inline-form"><input name="configuration_type" type="hidden" value="point" /><input name="configuration_id" type="hidden" value={point.id} /><input name="inspection_area_id" type="hidden" value={selectedArea.id} /><ConfirmRemoveButton confirmLabel="Confirm Deactivation" label="Deactivate" message="This point is excluded when new inspection checklists are generated. Existing inspection results are retained." title={`Deactivate ${point.point_name}?`} variant="text" /></form></td></tr>)}{!selectedPoints.length ? <tr><td colSpan={3}>No inspection points have been configured for this area.</td></tr> : null}</tbody></table></div>
        <form action={savePointAction} className="form-grid qa-add-point-form"><input name="inspection_area_id" type="hidden" value={selectedArea.id} /><input name="sort_order" type="hidden" value={nextPointOrder} /><h4>Add Inspection Point</h4><label>Inspection Point<input name="point_name" required /></label><label>Expected Value or Result<textarea name="expected_result" required rows={2} /></label><button className="small-action" type="submit">Add Inspection Point</button></form>
      </section> : <p className="fieldset-note">Run the Ex-Factory QA migration or add the first inspection area.</p>}
  </section>;
}
