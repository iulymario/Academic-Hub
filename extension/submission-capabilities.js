/** Product capability, not a permission grant. No authorized submission/status transport is installed.
 * A browser session, host permission, document-download permission or official mobile access cannot enable this.
 * There is deliberately no user preference or message that changes these capabilities.
 */
export const SUBMISSION_CAPABILITIES = Object.freeze({
  version: 1,
  mode: 'official-page',
  directSubmission: false,
  statusVerification: false,
  reason: 'authorization-not-configured',
})
