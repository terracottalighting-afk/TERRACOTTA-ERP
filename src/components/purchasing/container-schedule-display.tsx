import type { containerScheduleSummary } from "@/lib/container-schedule";
import { dateLabel } from "@/lib/formatters";
import { containerDetailHref, containerScheduleEditHref } from "@/lib/purchasing-navigation";

const fieldLabels = {
  actual_loading_date: "Edit Actual Loading",
  actual_vessel_departure_date: "Edit Actual Vessel Departure",
  actual_arrival_date: "Edit Actual Port Arrival",
  expected_arrival_date: "Edit Expected Arrival",
};

export function ContainerScheduleDisplay({ schedule: { primary, warnings, receiptBeforeDeparture }, container }: {
  schedule: ReturnType<typeof containerScheduleSummary>;
  container?: { id: string; purchasingOrigin?: string };
}) {
  const review = warnings.length ? (
    <details className="container-date-review">
      <summary>Review dates{container ? ` · ${warnings.length} ${warnings.length === 1 ? "issue" : "issues"}` : ""}
        {container && receiptBeforeDeparture ? <span>Warehouse receipt precedes vessel departure</span> : null}
      </summary>
      <ul>{warnings.map(({ message, targets }) => (
        <li key={message}>
          {message}
          {container ? <div className="container-review-links">{targets.map((target) => {
            const { id, purchasingOrigin } = container;
            const profile = containerDetailHref(id, "profile", purchasingOrigin);
            const link = target === "receipt" ? { href: containerDetailHref(id, "delivery_report", purchasingOrigin), label: "Review Delivery Report" }
              : target === "loaded_milestone" ? { href: `${profile}#container-recorded-loaded-date`, label: "View Recorded Loaded Date" }
              : target === "status" ? { href: `${profile}#container-current-status`, label: "View Container Status" }
              : { href: containerScheduleEditHref(id, purchasingOrigin, target), label: fieldLabels[target] };
            return <a className="table-link" href={link.href} key={target}>{link.label}</a>;
          })}</div> : null}
        </li>
      ))}</ul>
    </details>
  ) : null;

  if (container) return (
    <section aria-label="Arrival and delivery" className="container-arrival-callout">
      <span>{primary.label}</span>
      <strong>{dateLabel(primary.date)}</strong>
      {review}
    </section>
  );

  return (
    <div className="container-date-cell">
      <strong>{dateLabel(primary.date)}</strong>
      <small>{primary.label}</small>
      {review}
    </div>
  );
}
