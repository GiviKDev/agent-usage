import { readFileSync } from 'node:fs';
import { delivery, report } from './core/report.ts';
if (import.meta.main) {
  try {
    const paths = process.argv.slice(2);
    const scoped = paths[0] === '--work';
    if (scoped) paths.shift();
    const target = scoped ? paths.shift() : undefined;
    if (scoped && !target) throw new Error();
    if (paths.length !== 2) throw new Error();
    const data: unknown[] = paths.map((p) => JSON.parse(readFileSync(p, 'utf8')));
    console.log(
      JSON.stringify(
        target ? delivery(data[0], data[1], target) : report(data[0], data[1]),
        null,
        2,
      ),
    );
  } catch {
    console.error(
      'Cannot read normalized data. Check both JSON arrays, IDs, counts and conflicts.',
    );
    process.exitCode = 1;
  }
}
