export type Currency = 'EUR' | 'USD';

export type Money = Record<Currency, number>;

/** PassMark benchmark data matched to a server's CPU, totals cover all sockets. */
export interface CpuBenchmark {
	name: string;
	url: string;
	/** The PassMark entry is a related model or socket count, not the exact CPU. */
	approximate: boolean;
	cpuMark: number;
	singleThread: number | null;
	cores: number;
	threads: number;
	baseClock: number | null;
	turboClock: number | null;
	tdp: number | null;
	released: string | null;
	socket: string | null;
}

export interface Server {
	id: number;
	cpu: string;
	cpuCount: number;
	benchmark: CpuBenchmark | null;
	ramGb: number;
	ecc: boolean;
	/** Disks grouped by label, e.g. 2 × "512 GB SSD". */
	disks: { label: string; count: number }[];
	/** Number of drives per type. */
	drives: { nvme: number; sata: number; hdd: number };
	storageGb: number;
	gpu: string | null;
	/** Hardware lines from Hetzner: RAM modules, drive models, NIC, GPU. */
	details: string[];
	specials: string[];
	datacenter: string;
	location: string;
	bandwidthMbit: number;
	traffic: string;
	monthly: Money;
	hourly: Money;
	setup: Money;
	ipv4Monthly: Money;
	ipv4Hourly: Money;
	fixedPrice: boolean;
	/** Epoch milliseconds of the next auction price drop. */
	nextReduceAt: number;
}
