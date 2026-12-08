import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  squidReportingWagerGap,
  addOffTableSquidToReportingMaps
} from './squidSettlementReporting'

test('off-table zero-fish loser credits holder received in reporting maps', () => {
  const squidSettlePaid = new Map<number, number>()
  const squidSettleReceived = new Map<number, number>()

  addOffTableSquidToReportingMaps({
    participantUserIds: [1, 2, 3],
    fishByUserId: { 1: 2, 2: 0, 3: 0 },
    penaltyBb: 3,
    bigBlind: 100,
    resolvedPlayerUserIds: new Set([1]),
    idealPaidByUserId: new Map([
      [2, 600],
      [3, 600]
    ]),
    squidSettlePaid,
    squidSettleReceived
  })

  assert.equal(squidSettlePaid.get(2), 600)
  assert.equal(squidSettlePaid.get(3), 600)
  assert.equal(squidSettleReceived.get(1), 1200)
})

test('squidReportingWagerGap is reporting minus on-table chip ledger', () => {
  const gap = squidReportingWagerGap({
    userId: 1,
    reportingPaid: new Map(),
    reportingReceived: new Map([[1, 1200]]),
    chipPaid: new Map(),
    chipReceived: new Map([[1, 400]])
  })
  assert.equal(gap, 800)
})
