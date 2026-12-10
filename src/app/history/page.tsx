import { HistoryView } from "@/components/history-view";
import { listOwnAnalyses } from "@/lib/history";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "History — RoleRadar",
  description: "Review past analyses and track your score progress over time.",
};

export default async function HistoryPage() {
  return <HistoryView items={await listOwnAnalyses()} />;
}
