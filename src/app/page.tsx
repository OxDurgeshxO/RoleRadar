import { Landing } from "@/components/landing";
import { ROLE_SEEDS } from "@/db/roles-data";
import { buildSampleReport } from "@/lib/sample-report";

export default function HomePage() {
  return <Landing roles={ROLE_SEEDS} sample={buildSampleReport()} />;
}
