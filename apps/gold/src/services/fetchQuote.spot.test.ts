import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { goldApiSnapshotLagMs, isGoldApiSnapshotStale } from './fetchQuote'

describe('gold spot stale detection', () => {
  it('detects lag from updatedAt', () => {
    const ref = Date.parse('2026-12-10T12:00:00.000Z')
    const lag = goldApiSnapshotLagMs('2026-12-10T11:58:00.000Z', ref)
    assert.equal(lag, 120_000)
  })

  it('marks stale beyond threshold', () => {
    assert.equal(
      isGoldApiSnapshotStale('2026-12-10T06:00:00.000Z', 60_000),
      true
    )
  })
})
