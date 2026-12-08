import test from 'node:test'
import assert from 'node:assert/strict'

import {
  shouldBlockSquidMidRoundSeat,
  isSquidRoundBlockingWatcherSeat
} from './squidBetweenHands'
import {
  startSquidRound,
  clearRoomSquidRound,
  markSquidRoundIdleAfterSettle
} from './roomSquidRuntime'

const roomId = 900_001

test('active round blocks non-participant seat', () => {
  clearRoomSquidRound(roomId)
  startSquidRound({ roomId, participantUserIds: [1, 2, 3] })
  assert.equal(shouldBlockSquidMidRoundSeat(roomId, 99, true), true)
  assert.equal(shouldBlockSquidMidRoundSeat(roomId, 2, true), false)
  assert.equal(isSquidRoundBlockingWatcherSeat(roomId), true)
})

test('idle between squid rounds allows seat for newcomers', () => {
  clearRoomSquidRound(roomId)
  const active = startSquidRound({ roomId, participantUserIds: [1, 2, 3] })
  markSquidRoundIdleAfterSettle(roomId, active)
  assert.equal(shouldBlockSquidMidRoundSeat(roomId, 99, true), false)
  assert.equal(isSquidRoundBlockingWatcherSeat(roomId), false)
})

test('squid disabled never blocks', () => {
  clearRoomSquidRound(roomId)
  startSquidRound({ roomId, participantUserIds: [1, 2, 3] })
  assert.equal(shouldBlockSquidMidRoundSeat(roomId, 99, false), false)
})
