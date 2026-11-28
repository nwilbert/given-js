import { test } from '../fixtures.ts';
import { Given, When } from '../recorder.ts';

test.describe('shared setup', () => {
  test.beforeAll(async ({}, info) => {
    console.log(`beforeAll info: title=${JSON.stringify(info.title)} testId=${JSON.stringify(info.testId)} titlePath=${JSON.stringify(info.titlePath)}`);
    Given`a beforeAll step`;
    await Promise.resolve();
  });
  test.afterAll(() => {
    Given`an afterAll step`;
  });
  test('first', async () => {
    When`first runs`;
  });
  test('second', async () => {
    When`second runs`;
  });
});
