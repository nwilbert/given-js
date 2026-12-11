import { fileURLToPath } from 'node:url';

// From src/report/ and from dist/report/ alike, the package's pytest-given/ directory.
const SCRIPT = fileURLToPath(new URL('../../pytest-given/pytest-given.py', import.meta.url));

/**
 * Runs the pytest-given this release was tested with. uv checks every package against the hashes
 * in the script's lock, which `uvx` cannot, and runs no package's build code.
 */
export const LOCKED_PYTEST_GIVEN = ['uv', 'run', '--frozen', '--no-build', '--script', SCRIPT];
