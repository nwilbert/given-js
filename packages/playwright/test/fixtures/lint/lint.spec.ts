import { expect } from '@playwright/test';
import { Given, scenario, test, Then, When } from '@given-js/playwright';

test('a guest checks in', scenario(), () => {
  Given`a hotel with a free room`;
  When`the client checks in`;
  Then`the room is taken`;
  expect(1).toBe(1);
});
