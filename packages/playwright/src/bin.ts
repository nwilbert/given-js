#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { givenCommand } from '@given-js/core/adapter';
import * as command from './command.ts';

process.exitCode = await givenCommand(process.argv.slice(2), {
  adapter: '@given-js/playwright',
  command,
  skills: fileURLToPath(new URL('../skills/', import.meta.url)),
});
