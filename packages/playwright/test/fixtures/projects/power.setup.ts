import { Given, scenario, test } from '@given-js/playwright';

test('Turning on the power', scenario(), () => {
  Given`power`;
});
