import Link from "next/link";
import { BrandNames } from "@/components/brand-names";
import { ModulePlaceholder } from "@/components/ui";
import { PrimaryShowroomPerformanceReportControls } from "@/components/customers/primary-showroom-performance-report-controls";
import { PrimaryShowroomPerformanceResults } from "@/components/customers/primary-showroom-performance-results";
import { showroomPerformanceType, type ShowroomPerformance } from "@/lib/primary-showroom-performance";

type Report = {
  customerName: string;
  locationAddress: string;
  recipientEmail: string | null;
  showroomName: string;
  performance: ShowroomPerformance;
};

export async function PrimaryShowroomPerformanceReportPage({ customerId, enrollmentId, loadReport, reportType, reportEndDate, reportStartDate }: {
  customerId?: string;
  enrollmentId?: string;
  loadReport: (customerId: string, enrollmentId: string, startDate?: string, endDate?: string) => Promise<Report>;
  reportType?: string;
  reportEndDate?: string;
  reportStartDate?: string;
}) {
  if (!customerId || !enrollmentId) return <ModulePlaceholder moduleName="Primary Showroom performance report" />;
  const report = await loadReport(customerId, enrollmentId, reportStartDate, reportEndDate);
  const type = showroomPerformanceType(reportType);
  const reportTitle = type === "itemized" ? "Itemized Sales Report" : "Total Sales Report";
  const backHref = `/?${new URLSearchParams({
    module: "primary-showroom", customer: customerId, primary_showroom: enrollmentId, primary_showroom_tab: "performance",
    primary_showroom_performance_from: report.performance.startDate, primary_showroom_performance_to: report.performance.endDate,
    primary_showroom_performance_type: type,
  })}`;

  return <section className="quote-document-page showroom-performance-export">
    <div className="quote-document-controls print-hidden">
      <Link className="secondary-action" href={backHref}>Back to Performance</Link>
      {report.performance.error ? null : <PrimaryShowroomPerformanceReportControls recipientEmail={report.recipientEmail} reportTitle={reportTitle} showroomName={report.showroomName} />}
    </div>
    <article className="quote-document">
      <header className="quote-document-header">
        <div><span className="eyebrow"><BrandNames /></span><h2>{reportTitle}</h2></div>
      </header>
      <PrimaryShowroomPerformanceResults customerName={report.customerName} locationName={report.showroomName} locationAddress={report.locationAddress} performance={report.performance} reportType={type} />
    </article>
  </section>;
}
