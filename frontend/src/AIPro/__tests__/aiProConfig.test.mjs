import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ACTION_WORKFLOWS,
  SUGGESTED_PROMPTS,
  validateActionWorkflow,
} from '../data/aiProConfig.js'

test('SUGGESTED_PROMPTS provides live prompts for en and te without sample wording', () => {
  assert.ok(SUGGESTED_PROMPTS.en.length > 0)
  assert.ok(SUGGESTED_PROMPTS.te.length > 0)
  for (const prompt of SUGGESTED_PROMPTS.en) {
    assert.doesNotMatch(prompt, /sample|demo|preview/i)
  }
})

test('validateActionWorkflow enforces required and positive numeric fields', () => {
  const incomeWf = ACTION_WORKFLOWS.find((w) => w.key === 'income')
  const emptyErrors = validateActionWorkflow(incomeWf, {})
  assert.ok(emptyErrors.source)
  assert.ok(emptyErrors.amount)
  assert.ok(emptyErrors.date)

  const negativeAmountErrors = validateActionWorkflow(incomeWf, {
    source: 'Paddy Sale',
    amount: '-100',
    date: '2026-12-21',
  })
  assert.ok(negativeAmountErrors.amount)

  const validErrors = validateActionWorkflow(incomeWf, {
    source: 'Paddy Sale',
    amount: '45000',
    date: '2026-12-21',
  })
  assert.deepEqual(validErrors, {})
})
