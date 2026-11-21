import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { StoreDashboard } from "@/components/store-dashboard"
import { auth } from "@/lib/auth"

export default async function Page() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect("/sign-in")

  return (
    <StoreDashboard
      mapsBrowserKey={process.env.GOOGLE_MAPS_BROWSER_KEY ?? ""}
      userName="Équipe opérations"
      demoMode={false}
    />
  )
}
