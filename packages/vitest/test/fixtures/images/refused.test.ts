import { test } from 'vitest';
import { attach, scenario, Then } from '../../../src/index.ts';

test('Attaching no image', scenario(), () => {
  Then`it is no image`;
  attach('Kiosk', Buffer.from('plain'));
});
