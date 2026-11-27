import { setSourceMapsSupport } from 'node:module';

// Turns Node's source map cache on before the test files are compiled, so findSourceMap sees them.
setSourceMapsSupport(true);
