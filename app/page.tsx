import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { StoreDashboard } from "@/components/store-dashboard"
import { auth } from "@/lib/auth"

export default async function Page() {
  const session = await auth.api.getSession({ headers: await headers() })

  return (
    <StoreDashboard
      mapsBrowserKey={process.env.GOOGLE_MAPS_BROWSER_KEY ?? ""}
      userName={session?.user.name ?? "Visiteur démo"}
      demoMode={!session?.user}
    />
  )
}
