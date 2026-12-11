import type { Money, Server } from '$lib/types';
import { matchCpu } from './cpu-match';

/** The feed behind https://www.hetzner.com/sb/, prices in EUR and USD. Refreshed about every minute. */
export const AUCTION_DATA_URL = 'https://www.hetzner.com/_resources/app/data/app/live_data_sb.json';

interface RawMoney {
	EUR: number;
	USD: number;
}

interface RawServer {
	Id: number;
	Hardware: {
		/** CoreCount is the number of CPU sockets, not cores. */
		CPU: { Name: string; CoreCount: number };
		/** Total in GB. */
		RAM: { Size: number; ecc: boolean };
		Storage: {
			Disks: string[];
			/** Drive sizes in GB, one entry per drive. */
			Details: { nvme: number[]; sata: number[]; hdd: number[] };
		};
	};
	Prices: { monthly: RawMoney; hourly: RawMoney; setup: RawMoney; fixed: boolean };
	/** Per address; Amount addresses are included with the IPv4 add-on. */
	IPPrices: { monthly: RawMoney; hourly: RawMoney; Amount: number };
	Details: {
		Information: string[];
		Specials: string[];
		Traffic: string;
		Bandwidth: number;
		Datacenter: { Name: string };
	};
	Timer: { ReduceNextTimestamp: number };
}

export interface RawAuctionData {
	server: RawServer[];
}

const money = ({ EUR, USD }: RawMoney, times = 1): Money => ({
	EUR: EUR * times,
	USD: USD * times
});

const sum = (sizes: number[]) => sizes.reduce((total, size) => total + size, 0);

export function toServer(raw: RawServer): Server {
	const { CPU, RAM, Storage } = raw.Hardware;
	const { Information, Datacenter } = raw.Details;
	const sizes = Storage.Details;

	const disks = new Map<string, number>();
	for (const disk of Storage.Disks) disks.set(disk, (disks.get(disk) ?? 0) + 1);

	const gpu = Information.find((line) => line.startsWith('GPU'));

	return {
		id: raw.Id,
		cpu: CPU.Name,
		cpuCount: CPU.CoreCount,
		benchmark: matchCpu(CPU.Name, CPU.CoreCount),
		ramGb: RAM.Size,
		ecc: RAM.ecc,
		disks: Array.from(disks, ([label, count]) => ({ label, count })),
		drives: { nvme: sizes.nvme.length, sata: sizes.sata.length, hdd: sizes.hdd.length },
		storageGb: sum(sizes.nvme) + sum(sizes.sata) + sum(sizes.hdd),
		gpu: gpu ? gpu.replace(/^GPU\s*-?\s*/, '') : null,
		details: Information,
		specials: raw.Details.Specials,
		datacenter: Datacenter.Name,
		location: Datacenter.Name.split('-')[0],
		bandwidthMbit: raw.Details.Bandwidth,
		traffic: raw.Details.Traffic,
		monthly: money(raw.Prices.monthly),
		hourly: money(raw.Prices.hourly),
		setup: money(raw.Prices.setup),
		ipv4Monthly: money(raw.IPPrices.monthly, raw.IPPrices.Amount),
		ipv4Hourly: money(raw.IPPrices.hourly, raw.IPPrices.Amount),
		fixedPrice: raw.Prices.fixed,
		nextReduceAt: raw.Timer.ReduceNextTimestamp * 1000
	};
}
