import { cases } from '../../../src/index.ts';

cases([{ euros: 1 }]);
throw new Error('the file breaks while it is collected');
