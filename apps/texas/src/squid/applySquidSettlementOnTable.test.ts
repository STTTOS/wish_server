import type { Player } from 'texas-poker-core'

import test from 'node:test'
import assert from 'node:assert/strict'

import { applySquidSettlementOnTable } from './applySquidSettlementOnTable'

function mockPlayer(userId: number, balance: number): Player {
  const row = {
    balance,
    wager: 0,
    getUserInfo: () => ({ id: userId, name: `u${userId}` })
  }
  return row as unknown as Player
}

test('applySquidSettlementOnTable clips payment to loser balance', () => {
  const holder = mockPlayer(1, 1000)
  const loserFull = mockPlayer(2, 500)
  const loserShort = mockPlayer(3, 12)

  const { paidByUserId, receivedByUserId } = applySquidSettlementOnTable({
    seatedPlayers: [holder, loserFull, loserShort],
    participantUserIds: [1, 2, 3],
    fishByUserId: { 1: 1, 2: 0, 3: 0 },
    penaltyBb: 3,
    bigBlind: 10
  })

  assert.equal(paidByUserId.get(2), 30)
  assert.equal(loserFull.balance, 470)
  assert.equal(paidByUserId.get(3), 12)
  assert.equal(loserShort.balance, 0)
  assert.equal(receivedByUserId.get(1), 42)
  assert.equal(holder.balance, 1042)
})

test('applySquidSettlementOnTable pays multiple holders in userId order', () => {
  const h10 = mockPlayer(10, 0)
  const h20 = mockPlayer(20, 0)
  const loser = mockPlayer(30, 100)

  const { paidByUserId, receivedByUserId } = applySquidSettlementOnTable({
    seatedPlayers: [h10, h20, loser],
    participantUserIds: [10, 20, 30],
    fishByUserId: { 10: 1, 20: 1, 30: 0 },
    penaltyBb: 3,
    bigBlind: 10
  })

  assert.equal(paidByUserId.get(30), 60)
  assert.equal(receivedByUserId.get(10), 30)
  assert.equal(receivedByUserId.get(20), 30)
  assert.equal(loser.balance, 40)
})
