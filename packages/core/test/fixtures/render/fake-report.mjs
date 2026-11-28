// Stands in for pytest-given report: writes its arguments to the file -o names.
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
writeFileSync(args[args.indexOf('-o') + 1], args.join(' '));
