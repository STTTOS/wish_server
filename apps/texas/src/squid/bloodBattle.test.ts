import test from 'node:test'
import assert from 'node:assert/strict'

import {
  squidTotalFishInventory,
  squidReceivableFromOneLoser,
  computeSquidBloodBattleLedger,
  shouldEndSquidBloodBattleRound
} from './bloodBattle'

test('squidTotalFishInventory is N+4', () => {
  assert.equal(squidTotalFishInventory(3), 7)
  assert.equal(squidTotalFishInventory(5), 9)
})

test('computeSquidBloodBattleLedger: zero-fish participants pay each holder', () => {
  const penaltyBb = 3
  const bigBlind = 10
  const dueOneHolder = squidReceivableFromOneLoser({
    holderFishCount: 1,
    penaltyBb,
    bigBlind
  })
  assert.equal(dueOneHolder, 30)

  const { paidByUserId, receivedByUserId } = computeSquidBloodBattleLedger({
    participantUserIds: [1, 2, 3],
    fishByUserId: { 1: 1, 2: 0, 3: 0 },
    penaltyBb,
    bigBlind
  })

  assert.equal(paidByUserId.get(2), 30)
  assert.equal(paidByUserId.get(3), 30)
  assert.equal(receivedByUserId.get(1), 60)
})

test('computeSquidBloodBattleLedger: no zero-fish yields empty maps', () => {
  const { paidByUserId, receivedByUserId } = computeSquidBloodBattleLedger({
    participantUserIds: [1, 2],
    fishByUserId: { 1: 1, 2: 2 },
    penaltyBb: 3,
    bigBlind: 10
  })
  assert.equal(paidByUserId.size, 0)
  assert.equal(receivedByUserId.size, 0)
})

test('shouldEndSquidBloodBattleRound when inventory depleted or at most one fishless', () => {
  assert.equal(
    shouldEndSquidBloodBattleRound({
      participantUserIds: [1, 2, 3],
      fishByUserId: { 1: 1, 2: 0, 3: 0 },
      inventoryRemaining: 4
    }),
    false
  )
  assert.equal(
    shouldEndSquidBloodBattleRound({
      participantUserIds: [1, 2, 3],
      fishByUserId: { 1: 1, 2: 1, 3: 0 },
      inventoryRemaining: 2
    }),
    true
  )
  assert.equal(
    shouldEndSquidBloodBattleRound({
      participantUserIds: [1, 2, 3],
      fishByUserId: { 1: 1, 2: 0, 3: 0 },
      inventoryRemaining: 0
    }),
    true
  )
})
