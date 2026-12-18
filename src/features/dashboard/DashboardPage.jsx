import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { getBortleBadgeClasses } from '../../lib/bortle.js'
import {
  deleteObservation,
  OBSERVATION_STATUS,
  submitObservationForReview,
  subscribeToUserObservations,
  withdrawObservationToDraft,
} from '../../lib/firestore/index.js'

export function DashboardPage() {
  const { user, userProfile, isAdmin } = useAuth()
  const [observations, setObservations] = useState([])
  const [loading, setLoading] = useState(Boolean(user?.uid))
  const [activeFilter, setActiveFilter] = useState('all')
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    if (!user?.uid) {
      return
    }

    const unsubscribe = subscribeToUserObservations(
      user.uid,
      (data) => {
        setObservations(data)
        setLoading(false)
      },
      (err) => {
        console.error('Failed to sync user observations:', err)
        setActionError('Real-time connection error: could not sync observations.')
        setLoading(false)
      },
    )

    return () => {
      unsubscribe()
    }
  }, [user?.uid])

  async function handleSubmitReview(id) {
    setActionError('')
    setActionSuccess('')
    setBusyId(id)
    try {
      await submitObservationForReview(id, user)
      setActionSuccess('Observation submitted for administrator moderation.')
    } catch (err) {
      setActionError(err.message || 'Failed to submit observation for review.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleWithdraw(id) {
    setActionError('')
    setActionSuccess('')
    setBusyId(id)
    try {
      await withdrawObservationToDraft(id, user)
      setActionSuccess('Observation withdrawn back to draft status.')
    } catch (err) {
      setActionError(err.message || 'Failed to withdraw observation.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Are you sure you want to delete this observation draft?')) {
      return
    }
    setActionError('')
    setActionSuccess('')
    setBusyId(id)
    try {
      await deleteObservation(id, user)
      setActionSuccess('Observation deleted.')
    } catch (err) {
      setActionError(err.message || 'Failed to delete observation.')
    } finally {
      setBusyId(null)
    }
  }

  const filteredObservations = observations.filter((obs) => {
    if (activeFilter === 'all') return true
    return obs.status === activeFilter
  })

  const countDrafts = observations.filter((o) => o.status === OBSERVATION_STATUS.DRAFT).length
  const countPending = observations.filter((o) => o.status === OBSERVATION_STATUS.PENDING).length
  const countApproved = observations.filter((o) => o.status === OBSERVATION_STATUS.APPROVED).length
  const countRejected = observations.filter((o) => o.status === OBSERVATION_STATUS.REJECTED).length

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      {/* Observer Session Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs tracking-wide text-accent uppercase">
            Observer Session
          </p>
          <h1 className="mt-1 text-3xl font-medium tracking-tight text-ink sm:text-4xl">
            {userProfile?.displayName || user?.displayName || 'Observer Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {user?.email} • Role:{' '}
            <span className="font-mono text-ink">
              {isAdmin ? 'admin' : userProfile?.role || 'observer'}
            </span>
          </p>
        </div>
        <Link
          to="/observe"
          className="inline-flex items-center justify-center rounded-sm bg-accent px-4 py-2.5 text-sm font-medium text-bg hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-accent"
        >
          + Record Sky Observation
        </Link>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-6 rounded-sm border border-red-500/40 bg-red-950/20 p-4 text-sm text-red-200"
        >
          <p className="font-mono text-xs font-semibold text-red-400">Action Notice</p>
          <p className="mt-1">{actionError}</p>
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="mt-6 rounded-sm border border-emerald-500/40 bg-emerald-950/20 p-4 text-sm text-emerald-200"
        >
          <p className="font-mono text-xs font-semibold text-emerald-400">Notice</p>
          <p className="mt-1">{actionSuccess}</p>
        </div>
      )}

      {/* Observation Metric Summaries */}
      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-sm border border-line bg-surface p-4">
          <p className="font-mono text-xs text-muted uppercase">Total Records</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-ink">{observations.length}</p>
        </div>
        <div className="rounded-sm border border-line bg-surface p-4">
          <p className="font-mono text-xs text-muted uppercase">Drafts</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-yellow-400">{countDrafts}</p>
        </div>
        <div className="rounded-sm border border-line bg-surface p-4">
          <p className="font-mono text-xs text-muted uppercase">Pending Review</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-blue-400">{countPending}</p>
        </div>
        <div className="rounded-sm border border-line bg-surface p-4">
          <p className="font-mono text-xs text-muted uppercase">Approved</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400">{countApproved}</p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="mt-8 flex flex-wrap gap-2 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setActiveFilter('all')}
          className={`rounded-sm px-3 py-1.5 font-mono text-xs transition-colors ${
            activeFilter === 'all'
              ? 'bg-accent text-bg font-semibold'
              : 'border border-line bg-surface text-muted hover:text-ink'
          }`}
        >
          All ({observations.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveFilter(OBSERVATION_STATUS.DRAFT)}
          className={`rounded-sm px-3 py-1.5 font-mono text-xs transition-colors ${
            activeFilter === OBSERVATION_STATUS.DRAFT
              ? 'bg-accent text-bg font-semibold'
              : 'border border-line bg-surface text-muted hover:text-ink'
          }`}
        >
          Drafts ({countDrafts})
        </button>
        <button
          type="button"
          onClick={() => setActiveFilter(OBSERVATION_STATUS.PENDING)}
          className={`rounded-sm px-3 py-1.5 font-mono text-xs transition-colors ${
            activeFilter === OBSERVATION_STATUS.PENDING
              ? 'bg-accent text-bg font-semibold'
              : 'border border-line bg-surface text-muted hover:text-ink'
          }`}
        >
          Pending Review ({countPending})
        </button>
        <button
          type="button"
          onClick={() => setActiveFilter(OBSERVATION_STATUS.APPROVED)}
          className={`rounded-sm px-3 py-1.5 font-mono text-xs transition-colors ${
            activeFilter === OBSERVATION_STATUS.APPROVED
              ? 'bg-accent text-bg font-semibold'
              : 'border border-line bg-surface text-muted hover:text-ink'
          }`}
        >
          Approved ({countApproved})
        </button>
        {countRejected > 0 && (
          <button
            type="button"
            onClick={() => setActiveFilter(OBSERVATION_STATUS.REJECTED)}
            className={`rounded-sm px-3 py-1.5 font-mono text-xs transition-colors ${
              activeFilter === OBSERVATION_STATUS.REJECTED
                ? 'bg-accent text-bg font-semibold'
                : 'border border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            Needs Revision ({countRejected})
          </button>
        )}
      </div>

      {/* Observation Records List */}
      <div className="mt-6">
        {loading ? (
          <div className="rounded-sm border border-line bg-surface p-8 text-center">
            <p className="font-mono text-xs tracking-wider text-muted uppercase">
              Loading your observation records...
            </p>
          </div>
        ) : filteredObservations.length === 0 ? (
          <div className="rounded-sm border border-line bg-surface p-8 text-center sm:p-12">
            <p className="font-mono text-xs tracking-wider text-muted uppercase">
              No Observations Found
            </p>
            <h2 className="mt-2 text-xl font-medium text-ink">
              {activeFilter === 'all'
                ? 'You have not created any sky observations yet.'
                : `No observations with status "${activeFilter}".`}
            </h2>
            <p className="mt-2 text-sm text-muted">
              Submit your night sky light pollution reading and help build the community record for India.
            </p>
            <Link
              to="/observe"
              className="mt-6 inline-flex items-center justify-center rounded-sm bg-accent px-4 py-2 text-sm font-medium text-bg hover:bg-accent/90"
            >
              Start New Observation
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredObservations.map((obs) => {
              const isBusy = busyId === obs.id
              const isDraft = obs.status === OBSERVATION_STATUS.DRAFT
              const isPending = obs.status === OBSERVATION_STATUS.PENDING
              const isApproved = obs.status === OBSERVATION_STATUS.APPROVED
              const isRejected = obs.status === OBSERVATION_STATUS.REJECTED

              return (
                <div
                  key={obs.id}
                  className="rounded-sm border border-line bg-surface p-6 transition-colors hover:border-line/80"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex rounded-sm px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider ${
                            isApproved
                              ? 'border border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                              : isPending
                              ? 'border border-blue-500/40 bg-blue-950/40 text-blue-300'
                              : isRejected
                              ? 'border border-red-500/40 bg-red-950/40 text-red-300'
                              : 'border border-yellow-500/40 bg-yellow-950/40 text-yellow-300'
                          }`}
                        >
                          {obs.status}
                        </span>
                        {obs.bortleScale && (
                          <span
                            className={`inline-flex rounded-sm border px-2 py-0.5 font-mono text-[11px] font-semibold ${getBortleBadgeClasses(obs.bortleScale)}`}
                          >
                            Bortle Class {obs.bortleScale}
                          </span>
                        )}
                        <span className="text-xs text-muted">
                          {obs.place || obs.city || 'Observation Site'}
                          {obs.state ? `, ${obs.state}` : ''}
                        </span>
                        {obs.sqm && (
                          <span className="font-mono text-xs text-muted/90">
                            • SQM: {obs.sqm} mag/arcsec²
                          </span>
                        )}
                        {obs.observedAt && (
                          <span className="font-mono text-xs text-muted/80">
                            • {new Date(obs.observedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2 text-lg font-medium text-ink">{obs.title}</h3>

                      {obs.location?.placeName && (
                        <p className="mt-1 font-mono text-xs text-muted">
                          Site: {obs.location.placeName}
                        </p>
                      )}

                      {obs.notes && (
                        <p className="mt-2 text-sm text-muted/90 line-clamp-2">{obs.notes}</p>
                      )}

                      {isRejected && obs.rejectionReason && (
                        <div className="mt-3 rounded-sm border border-red-500/30 bg-red-950/20 p-2.5 text-xs text-red-200">
                          <span className="font-mono font-semibold text-red-400">
                            Moderator Feedback:{' '}
                          </span>
                          {obs.rejectionReason}
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0">
                      {isDraft && (
                        <>
                          <Link
                            to={`/observe?edit=${obs.id}`}
                            className="rounded-sm border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink hover:bg-surface-2/80"
                          >
                            Edit Draft
                          </Link>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSubmitReview(obs.id)}
                            className="rounded-sm bg-accent px-3 py-1.5 text-xs font-medium text-bg hover:bg-accent/90 disabled:opacity-60"
                          >
                            {isBusy ? 'Submitting...' : 'Submit for Review'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(obs.id)}
                            className="rounded-sm border border-line bg-bg px-2.5 py-1.5 text-xs text-red-400 hover:text-red-300 disabled:opacity-60"
                          >
                            Delete
                          </button>
                        </>
                      )}

                      {isPending && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleWithdraw(obs.id)}
                          className="rounded-sm border border-line bg-surface-2 px-3 py-1.5 text-xs text-muted hover:text-ink disabled:opacity-60"
                        >
                          {isBusy ? 'Processing...' : 'Withdraw to Draft'}
                        </button>
                      )}

                      {isRejected && (
                        <Link
                          to={`/observe?edit=${obs.id}`}
                          className="rounded-sm bg-accent px-3 py-1.5 text-xs font-medium text-bg hover:bg-accent/90"
                        >
                          Revise & Resubmit
                        </Link>
                      )}

                      {isApproved && (
                        <span className="font-mono text-xs text-emerald-400">
                          ✓ Published to Community
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
