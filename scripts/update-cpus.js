// Rebuilds src/lib/server/cpus.json from PassMark's CPU list.
//
// PassMark blocks scripted downloads, so grab the data in a browser: open
// https://www.cpubenchmark.net/CPU_mega_page.html, find the request to /data/ in the
// network tab and save its JSON response. Then run:
//
//   pnpm update-cpus path/to/passmark.json

import { readFileSync, writeFileSync } from 'node:fs';

const input = process.argv[2];
if (!input) {
	console.error('Usage: pnpm update-cpus <passmark-data.json>');
	process.exit(1);
}

const { data } = JSON.parse(readFileSync(input, 'utf8'));

/** PassMark mixes numbers, "1,234" strings, "NA", "" and "-1"; anything not positive is unknown. */
function num(value) {
	const n = Number(String(value).replaceAll(',', ''));
	return Number.isFinite(n) && n > 0 ? n : null;
}

const rows = data
	.map((cpu) => {
		const cores = num(cpu.cores) ?? 0;
		const efficiencyCores = num(cpu.secondaryCores) ?? 0;
		return {
			id: Number(cpu.id),
			name: cpu.name.trim(),
			cpuCount: num(cpu.cpuCount) ?? 1,
			cpuMark: num(cpu.cpumark),
			singleThread: num(cpu.thread),
			// Per socket; hybrid CPUs list efficiency cores separately.
			cores: cores + efficiencyCores,
			threads:
				cores * (num(cpu.logicals) ?? 1) + efficiencyCores * (num(cpu.secondaryLogicals) ?? 1),
			baseClock: num(cpu.speed),
			turboClock: num(cpu.turbo),
			tdp: num(cpu.tdp),
			released: cpu.date || null,
			socket: cpu.socket && cpu.socket !== 'Unknown' ? cpu.socket : null,
			samples: num(cpu.samples) ?? 0
		};
	})
	.filter((cpu) => cpu.cpuMark !== null)
	.sort((a, b) => a.name.localeCompare(b.name) || a.cpuCount - b.cpuCount);

// One entry per line keeps diffs of future updates readable.
const output = `[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]\n`;
writeFileSync(new URL('../src/lib/server/cpus.json', import.meta.url), output);
console.log(`Wrote ${rows.length} CPUs`);
