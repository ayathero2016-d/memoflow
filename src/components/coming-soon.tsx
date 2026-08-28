import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function ComingSoon({
  title,
  description,
  phase,
}: {
  title: string;
  description: string;
  phase: string;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-lg">
            🚧
          </div>
          <p className="font-medium">This module arrives in {phase}</p>
          <p className="max-w-md text-sm text-muted-foreground">
            The foundation (auth, tenant isolation, dashboards) is live. This
            page will be implemented in the next build phase.
          </p>
        </CardContent>
      </Card>
      <div className="flex justify-center">
        <Button asChild variant="outline">
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}