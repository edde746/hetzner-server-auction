import type { PageLoad } from './$types';
import cpus from '$lib/cpus';
import fuzzysort from 'fuzzysort';

type IpPrice = {
	Monthly: number;
	Hourly: number;
	Amount: number;
};

type ServerDiskData = {
	nvme: number[];
	sata: number[];
	hdd: number[];
	general: number[];
};

type CpuInfo = {
	id: string;
	name: string;
	price: string;
	cpumark: string;
	thread: string;
	value: string;
	threadValue: string;
	tdp: string;
	powerPerf: string;
	date: string;
	socket: string;
	cat: string;
	speed: string;
	turbo: string;
	cpuCount: number;
	cores: string;
	logicals: string;
	secondaryCores: string;
	secondaryLogicals: string;
	rank: number;
	samples: string;
	href: string;
	output: boolean;
};

type Server = {
	id: number;
	key: number;
	name: string;
	description: string[];
	information: string[];
	category: string;
	cat_id: number;
	cpu: string;
	cpu_count: number;
	is_highio: boolean;
	traffic: string;
	bandwidth: number;
	ram: string[];
	ram_size: number;
	price: number;
	setup_price: number;
	hourly_price: number;
	hdd_arr: string[];
	hdd_hr: string[];
	hdd_size: number;
	hdd_count: number;
	serverDiskData: ServerDiskData;
	is_ecc: boolean;
	datacenter: string;
	datacenter_hr: string;
	specials: string[];
	dist: string[];
	fixed_price: boolean;
	next_reduce: number;
	next_reduce_hr: boolean;
	next_reduce_timestamp: number;
	ip_price: IpPrice;
};

export const load: PageLoad = async ({}) => {
	const { server } = await fetch(
		'https://www.hetzner.com/_resources/app/data/app/live_data_sb_EUR.json'
	).then((res) => res.json());

	// Sort CPU data by samples (higher sample count = more reliable) and prepare for fuzzysort
	const sortedCpus = [...cpus.data].sort((a, b) => {
		const aSamples = parseInt(a.samples) || 0;
		const bSamples = parseInt(b.samples) || 0;
		return bSamples - aSamples; // Descending order (higher samples first)
	});

	const cpuTargets = sortedCpus.map((cpu) => ({
		...cpu,
		target: cpu.name
	}));

	let exactMatches = 0;
	let fuzzyMatches = 0;
	let noMatches = 0;

	const serversWithCpu: (Server & {
		cpuInfo?: CpuInfo;
	})[] = (server as Server[]).map((srv) => {
		// Try exact match first (case insensitive) using sorted CPU data
		let cpuInfo = sortedCpus.find((cpu) => cpu.name.toLowerCase() === srv.cpu.toLowerCase());

		if (cpuInfo) {
			exactMatches++;
		} else {
			// Use fuzzysort for fuzzy matching
			const results = fuzzysort.go(srv.cpu, cpuTargets, {
				key: 'target',
				limit: 5,
				threshold: -10000 // Allow weaker matches but still filter out very poor ones
			});

			if (results.length > 0) {
				cpuInfo = results[0].obj;
				fuzzyMatches++;
			} else {
				noMatches++;
			}
		}

		return {
			...srv,
			cpuInfo
		};
	});

	return { servers: serversWithCpu };
};
