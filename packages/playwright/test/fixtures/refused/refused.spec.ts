import { test as playwrightTest } from '@playwright/test';
import { attach, Given, scenario, test, Then, When } from '@given-js/playwright';

test.describe('hooks', () => {
  test.beforeEach(() => {
    Given`a cup`;
    When`I pay early`;
  });
  test.afterEach(() => {
    Then`it is late`;
  });
  test('steps in the wrong hooks', scenario(), () => {
    When`I pay`;
  });
});

test.fail('swallows a refusal', scenario(), () => {
  attach('State', 'no step is open');
});

test('refused once', scenario(), ({}, testInfo) => {
  if (testInfo.retry === 0) attach('State', 'no step is open');
});

playwrightTest("on Playwright's own test", scenario(), () => {});

test('unnarrated', () => {
  Given`nothing`;
});
