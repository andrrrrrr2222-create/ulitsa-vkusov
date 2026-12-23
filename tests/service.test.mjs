import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/game/service.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2022 },
}).outputText;
const rules = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} should be ${expected}`);

test('reputation is clamped and invalid values receive the safe default', () => {
  assert.equal(rules.clampReputation(-10), 0);
  assert.equal(rules.clampReputation(130), 100);
  assert.equal(rules.clampReputation(Number.NaN), 50);
});

test('service speed changes reputation in the expected bands', () => {
  near(rules.serviceReputationDelta(2), 1.2);
  near(rules.serviceReputationDelta(7), 0.7);
  near(rules.serviceReputationDelta(12), 0.2);
  near(rules.serviceReputationDelta(18), -0.4);
});

test('reputation bonuses remain bounded', () => {
  near(rules.reputationTipMultiplier(0), 0.8);
  near(rules.reputationTipMultiplier(100), 1.2);
  near(rules.reputationFlowMultiplier(0), 0.9);
  near(rules.reputationFlowMultiplier(100), 1.1);
});

test('chef focus migration accepts known values and safely resets unknown data', () => {
  assert.equal(rules.normalizeChefFocus('income'), 'income');
  assert.equal(rules.normalizeChefFocus('speed'), 'speed');
  assert.equal(rules.normalizeChefFocus('service'), 'service');
  assert.equal(rules.normalizeChefFocus(undefined), 'none');
  assert.equal(rules.normalizeChefFocus('broken-save-value'), 'none');
  assert.equal(rules.canChooseChefFocus(4, 'none'), false);
  assert.equal(rules.canChooseChefFocus(5, 'none'), true);
  assert.equal(rules.canChooseChefFocus(10, 'speed'), false);
});

test('income and speed specializations apply bounded eight-percent bonuses', () => {
  near(rules.chefIncomeMultiplier('income'), 1.08);
  near(rules.chefIncomeMultiplier('speed'), 1);
  near(rules.chefSpeedMultiplier('speed'), 1.08);
  near(rules.chefSpeedMultiplier('income'), 1);
});

test('service specialization improves positive reputation and tips without amplifying penalties', () => {
  near(rules.chefServiceDelta(1.2, 'service'), 1.5);
  near(rules.chefServiceDelta(0.7, 'service'), 0.875);
  near(rules.chefServiceDelta(-0.4, 'service'), -0.4);
  near(rules.chefTipMultiplier('service'), 1.05);
  near(rules.chefTipMultiplier('income'), 1);
});
