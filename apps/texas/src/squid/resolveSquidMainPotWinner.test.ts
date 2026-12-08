import type { Player } from 'texas-poker-core'

import test from 'node:test'
import assert from 'node:assert/strict'

import { resolveSoloMainPotWinnerForSquid } from './resolveSquidMainPotWinner'

function mockPlayer(
  id: number,
  status: 'in' | 'out',
  rankStrength: number
): Player {
  return {
    getStatus: () => status,
    getUserInfo: () => ({ id, name: `p${id}` }),
    rankStrength
  } as Player
}

test('fold_win: sole active player', () => {
  const id = resolveSoloMainPotWinnerForSquid({
    handPayload: { outcome: 'fold_win' } as never,
    seatedPlayers: [mockPlayer(1, 'out', 0), mockPlayer(2, 'in', 100)]
  })
  assert.equal(id, 2)
})

test('showdown: single run unique winnerUserIds', () => {
  const id = resolveSoloMainPotWinnerForSquid({
    handPayload: {
      outcome: 'showdown',
      runCount: 1,
      runs: [{ runIndex: 1, boardPokes: [], winnerUserIds: [7] }]
    } as never,
    seatedPlayers: [mockPlayer(7, 'in', 500), mockPlayer(8, 'in', 100)]
  })
  assert.equal(id, 7)
})

test('showdown: chop on single run', () => {
  const id = resolveSoloMainPotWinnerForSquid({
    handPayload: {
      outcome: 'showdown',
      runs: [{ runIndex: 1, boardPokes: [], winnerUserIds: [7, 8] }]
    } as never,
    seatedPlayers: [mockPlayer(7, 'in', 500), mockPlayer(8, 'in', 500)]
  })
  assert.equal(id, null)
})

test('dual run: same unique winner on both runs', () => {
  const id = resolveSoloMainPotWinnerForSquid({
    handPayload: {
      outcome: 'showdown',
      runCount: 2,
      runs: [
        { runIndex: 1, boardPokes: [], winnerUserIds: [3] },
        { runIndex: 2, boardPokes: [], winnerUserIds: [3] }
      ]
    } as never,
    seatedPlayers: [mockPlayer(3, 'in', 900), mockPlayer(4, 'in', 200)]
  })
  assert.equal(id, 3)
})

test('dual run: different winners per run', () => {
  const id = resolveSoloMainPotWinnerForSquid({
    handPayload: {
      outcome: 'showdown',
      runCount: 2,
      runs: [
        { runIndex: 1, boardPokes: [], winnerUserIds: [3] },
        { runIndex: 2, boardPokes: [], winnerUserIds: [4] }
      ]
    } as never,
    seatedPlayers: [mockPlayer(3, 'in', 900), mockPlayer(4, 'in', 200)]
  })
  assert.equal(id, null)
})

test('dual run: chop on either run', () => {
  const id = resolveSoloMainPotWinnerForSquid({
    handPayload: {
      outcome: 'showdown',
      runCount: 2,
      runs: [
        { runIndex: 1, boardPokes: [], winnerUserIds: [3, 4] },
        { runIndex: 2, boardPokes: [], winnerUserIds: [3] }
      ]
    } as never,
    seatedPlayers: [mockPlayer(3, 'in', 900), mockPlayer(4, 'in', 900)]
  })
  assert.equal(id, null)
})
