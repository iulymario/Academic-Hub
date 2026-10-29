import { useId } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ShieldAlert } from 'lucide-react'
import { SUBMISSION_CAPABILITIES } from '../../assignments/submissionPolicy'
import type { LocalPreparationState } from '../../assignments/submissionPolicy'

/** Official-page-only mode: no transport, submit button, credential fields or fake success transitions. */
export default function AssignmentSubmissionPanel({ children, localState }: { children: ReactNode; localState: LocalPreparationState }) {
  const { t } = useTranslation(), heading = useId()
  return <section className="assignment-submission-panel" aria-labelledby={heading} data-submission-mode={SUBMISSION_CAPABILITIES.mode}>
    <h3 id={heading}><ShieldAlert size={19} aria-hidden="true" />{t('submissionPanel.title')}</h3>
    {children}
    <div className="assignment-submission-summary">
      <dl className="assignment-details">
        <div><dt>{t('submissionPanel.localState')}</dt><dd>{t(`submissionPanel.states.${localState}`)}</dd></div>
        <div><dt>{t('submissionPanel.remoteState')}</dt><dd>{t('submissionPanel.states.unknown')}</dd></div>
        <div><dt>{t('submissionPanel.confirmationId')}</dt><dd>{t('submissionPanel.notAvailable')}</dd></div>
        <div><dt>{t('submissionPanel.formats')}</dt><dd>{t('submissionPanel.unverified')}</dd></div>
        <div><dt>{t('submissionPanel.fileLimits')}</dt><dd>{t('submissionPanel.unverified')}</dd></div>
        <div><dt>{t('submissionPanel.finalStep')}</dt><dd>{t('submissionPanel.unverified')}</dd></div>
      </dl>
      <p className="assignment-warning">{t('submissionPanel.noAuthorization')}</p>
      <p className="assignment-muted">{t('submissionPanel.unknownStatus')}</p>
      <ol className="assignment-handoff-steps">
        <li>{t('submissionPanel.stepReview')}</li>
        <li>{t('submissionPanel.stepUpload')}</li>
        <li>{t('submissionPanel.stepConfirm')}</li>
        <li>{t('submissionPanel.stepVerify')}</li>
      </ol>
      <p className="assignment-muted">{t('submissionPanel.noOverwrite')}</p>
    </div>
  </section>
}
