import { test } from 'node:test'
import assert from 'node:assert/strict'

import { buildSquidBloodBattleRulesZh } from './rulesCopy'

test('buildSquidBloodBattleRulesZh includes configured min participants', () => {
  const text = buildSquidBloodBattleRulesZh({
    penaltyBb: 3,
    minParticipants: 6
  })
  assert.match(text, /达到 6 人/)
  assert.match(text, /不足 6 人/)
  assert.doesNotMatch(text, /至少 3 人/)
})
