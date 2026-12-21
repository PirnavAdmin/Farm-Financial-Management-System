import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ACTION_WORKFLOWS,
  getDemoAssistantReply,
  validateActionWorkflow,
} from '../data/aiProDemoData.js'

test('getDemoAssistantReply returns clearly labelled demo replies by topic', () => {
  assert.match(getDemoAssistantReply('Best crop for Kharif?'), /Demo Response/i)
  assert.match(getDemoAssistantReply('income vs expense'), /Income|Cash flow/i)
  assert.match(getDemoAssistantReply('low stock items'), /Urea|stock/i)
  assert.match(getDemoAssistantReply('hello', 0, 'te'), /తెలుగు/)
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
