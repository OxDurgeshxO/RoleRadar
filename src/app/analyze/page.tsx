import { Analyzer } from "@/components/analyzer";

export const metadata = {
  title: "Analyzer — RoleRadar",
  description: "Upload or paste a resume and score it against curated job roles.",
};

export default async function AnalyzePage({
  searchParams,
}: {
  searchParams: Promise<{ sample?: string; role?: string }>;
}) {
  const { sample, role } = await searchParams;
  return <Analyzer initialSampleId={sample ?? null} initialRole={role ?? null} />;
}
