import { SharePortalClient } from "@/components/share/SharePortalClient";

export default async function ShareIdPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SharePortalClient routeShareId={id} />;
}
