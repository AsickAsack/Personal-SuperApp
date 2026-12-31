import { PageHeader } from "./PageHeader";

export function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <p className="px-6 py-4 text-sm text-muted-foreground">아직 만들고 있습니다.</p>
    </>
  );
}
