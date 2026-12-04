import { Suspense } from "react";
import { ReportFlow } from "@/components/reporting/report-flow";
export default function Page() {
  return (
    <Suspense>
      <ReportFlow />
    </Suspense>
  );
}
