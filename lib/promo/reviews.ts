import type { PromoGroup } from "./types"

export const reviewStatuses = ["new", "review", "false_positive", "confirmed"] as const
export type ReviewStatus = typeof reviewStatuses[number]
export const reviewLabels: Record<ReviewStatus, string> = {
  new: "Nouveau",
  review: "À vérifier",
  false_positive: "Faux positif",
  confirmed: "Suspect confirmé",
}

export type ReviewEvent = {
  id: string
  groupKey: string
  customerIds: string[]
  couponCodes: string[]
  previousStatus: ReviewStatus
  newStatus: ReviewStatus
  note: string
  authorName: string
  createdAt: string
}

export function latestReviews(events: ReviewEvent[]): Map<string, ReviewEvent> {
  const latest = new Map<string, ReviewEvent>()
  for (const event of events) {
    const previous = latest.get(event.groupKey)
    if (!previous || event.createdAt > previous.createdAt || (event.createdAt === previous.createdAt && event.id > previous.id)) latest.set(event.groupKey, event)
  }
  return latest
}

export function findReopenedGroups(groups: PromoGroup[], events: ReviewEvent[]): { group: PromoGroup; previous: ReviewEvent }[] {
  const latest = latestReviews(events)
  const falsePositives = [...latest.values()].filter((event) => event.newStatus === "false_positive")
  return groups.flatMap((group) => {
    if (latest.has(group.key)) return []
    const candidates = falsePositives.filter((event) => event.customerIds.length >= 2 && event.customerIds.length < group.customerIds.length && event.customerIds.every((id) => group.customerIds.includes(id)))
    candidates.sort((a, b) => b.customerIds.length - a.customerIds.length || b.createdAt.localeCompare(a.createdAt))
    return candidates[0] ? [{ group, previous: candidates[0] }] : []
  })
}
