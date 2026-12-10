import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  _resetGoldSpotRouteForTests,
  getGoldSpotRouteStatus,
  primaryUnhealthyLongEnough
} from './goldSpotRouter'

describe('goldSpotRouter', () => {
  it('failover only after sustained unhealthy window', () => {
    const after = 90_000
    assert.equal(primaryUnhealthyLongEnough(1000, 1000 + 89_999, after), false)
    assert.equal(primaryUnhealthyLongEnough(1000, 1000 + 90_000, after), true)
  })

  it('starts on gold-api', () => {
    _resetGoldSpotRouteForTests()
    assert.equal(getGoldSpotRouteStatus().active, 'gold-api')
  })
})
