import type { Player } from 'texas-poker-core'

import test from 'node:test'
import assert from 'node:assert/strict'

import { applySquidSettlementOnTable } from './applySquidSettlementOnTable'

function mockPlayer(userId: number, balance: number): Player {
  const row = {
    balance,
    wager: 100,
    getUserInfo: () => ({ id: userId, name: `u${userId}` })
  }
  return row as unknown as Player
}

test('applySquidSettlementOnTable does not move table balance or wager', () => {
  const holder = mockPlayer(1, 1000)
  const loser = mockPlayer(2, 500)

  const { paidByUserId, receivedByUserId } = applySquidSettlementOnTable({
    seatedPlayers: [holder, loser],
    participantUserIds: [1, 2],
    fishByUserId: { 1: 1, 2: 0 },
    penaltyBb: 3,
    bigBlind: 10
  })

  assert.equal(paidByUserId.size, 0)
  assert.equal(receivedByUserId.size, 0)
  assert.equal(holder.balance, 1000)
  assert.equal(holder.wager, 100)
  assert.equal(loser.balance, 500)
  assert.equal(loser.wager, 100)
})
