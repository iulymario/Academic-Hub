export interface SyncAllSummary {
  folders?: { discovered: number; processed: number; successful: number; failed: number; failures: { courseUrl: string; folderUrl: string; title: string; error: string }[] }
  state: 'completed' | 'cancelled' | 'interrupted'
  discovered: number; processed: number; successful: number; failed: number
  skippedCards: number; skippedActivities: number
  failures: { url: string; title: string; error: string }[]
}
export function syncAllSummary(value: unknown): SyncAllSummary
