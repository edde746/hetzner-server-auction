<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import {
		countries,
		formatPrice,
		hourlyPrice,
		monthlyPrice,
		type PriceOptions
	} from '$lib/pricing';
	import type { Currency, Server } from '$lib/types';

	let { data } = $props();

	const locationNames: Record<string, string> = {
		FSN1: 'Falkenstein',
		NBG1: 'Nuremberg',
		HEL1: 'Helsinki'
	};

	// Pricing preferences, remembered across visits.
	const PREFERENCES_KEY = 'preferences';
	let currency = $state<Currency>('EUR');
	let country = $state('none');
	let ipv4 = $state(true);
	let preferencesLoaded = $state(false);

	const vat = $derived(countries.find((c) => c.code === country)?.vat ?? 0);
	const priceOptions: PriceOptions = $derived({ currency, vat, ipv4 });
	const price = (server: Server) => monthlyPrice(server, priceOptions);

	type Bound = number | null;
	type DriveType = 'any' | 'nvme' | 'sata' | 'hdd';
	const defaultFilters = () => ({
		priceMin: null as Bound,
		priceMax: null as Bound,
		ramMin: null as Bound,
		ramMax: null as Bound,
		coresMin: null as Bound,
		coresMax: null as Bound,
		storageMinTb: null as Bound,
		drive: 'any' as DriveType,
		location: 'all',
		ecc: false,
		gpu: false
	});
	type RangeKey = 'priceMin' | 'priceMax' | 'ramMin' | 'ramMax' | 'coresMin' | 'coresMax';

	let search = $state('');
	let filters = $state(defaultFilters());
	let sortBy = $state('price');
	let sortOrder = $state<'asc' | 'desc'>('asc');
	let filterDialog: HTMLDialogElement;

	const activeFilterCount = $derived.by(() => {
		const defaults = defaultFilters();
		return (Object.keys(defaults) as (keyof typeof defaults)[]).filter(
			(key) => filters[key] !== defaults[key]
		).length;
	});

	interface SortOption {
		value: string;
		label: string;
		/** The direction that puts the best servers first. */
		order: 'asc' | 'desc';
		/** Servers without a value (no benchmark, fixed price) always sort last. */
		metric: (server: Server) => number | string | null;
		/** Shown on cards for derived metrics. */
		format?: (value: number) => string;
	}

	const perUnit = (unit: string) => (value: number) => `${formatPrice(value, currency)} / ${unit}`;

	const sortOptions: SortOption[] = [
		{ value: 'price', label: 'Price', order: 'asc', metric: price },
		{
			value: 'price_per_cpumark',
			label: 'Price / CPU Mark',
			order: 'asc',
			metric: (s) => s.benchmark && (price(s) / s.benchmark.cpuMark) * 1000,
			format: perUnit('1k CPU Mark')
		},
		{
			value: 'price_per_thread',
			label: 'Price / single-thread score',
			order: 'asc',
			metric: (s) =>
				s.benchmark?.singleThread ? (price(s) / s.benchmark.singleThread) * 1000 : null,
			format: perUnit('1k single-thread')
		},
		{
			value: 'price_per_ram_gb',
			label: 'Price / GB RAM',
			order: 'asc',
			metric: (s) => price(s) / s.ramGb,
			format: perUnit('GB RAM')
		},
		{
			value: 'price_per_storage_tb',
			label: 'Price / TB storage',
			order: 'asc',
			metric: (s) => (s.storageGb ? price(s) / (s.storageGb / 1000) : null),
			format: perUnit('TB storage')
		},
		{
			value: 'cpumark',
			label: 'CPU Mark',
			order: 'desc',
			metric: (s) => s.benchmark?.cpuMark ?? null
		},
		{
			value: 'thread',
			label: 'Single-thread score',
			order: 'desc',
			metric: (s) => s.benchmark?.singleThread ?? null
		},
		{
			value: 'cores',
			label: 'CPU cores',
			order: 'desc',
			metric: (s) => s.benchmark?.cores ?? null
		},
		{ value: 'ram', label: 'RAM', order: 'desc', metric: (s) => s.ramGb },
		{ value: 'storage', label: 'Storage', order: 'desc', metric: (s) => s.storageGb },
		{
			value: 'next_reduce',
			label: 'Next price drop',
			order: 'asc',
			metric: (s) => (s.fixedPrice ? null : s.nextReduceAt)
		},
		{ value: 'datacenter', label: 'Datacenter', order: 'asc', metric: (s) => s.datacenter }
	];
	const activeSort = $derived(sortOptions.find((o) => o.value === sortBy) ?? sortOptions[0]);

	const locationOptions = $derived.by(() => {
		const datacenters = new Map<string, Set<string>>();
		for (const { location, datacenter } of data.servers) {
			datacenters.set(location, (datacenters.get(location) ?? new Set()).add(datacenter));
		}
		return [...datacenters]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([location, names]) => ({
				location,
				label: locationNames[location] ?? location,
				datacenters: [...names].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
			}));
	});

	const searchIndex = $derived(
		new Map(
			data.servers.map((s) => [
				s.id,
				[
					s.id,
					s.cpu,
					s.benchmark?.name,
					s.datacenter,
					locationNames[s.location],
					...s.details,
					...s.specials
				]
					.filter(Boolean)
					.join(' ')
					.toLowerCase()
			])
		)
	);

	const inRange = (value: number, min: Bound, max: Bound) =>
		(min === null || value >= min) && (max === null || value <= max);

	const results = $derived.by(() => {
		const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
		const direction = sortOrder === 'asc' ? 1 : -1;
		const f = filters;
		return data.servers
			.filter((s) => {
				const text = searchIndex.get(s.id) ?? '';
				if (!terms.every((term) => text.includes(term))) return false;
				if (!inRange(price(s), f.priceMin, f.priceMax)) return false;
				if (!inRange(s.ramGb, f.ramMin, f.ramMax)) return false;
				if ((f.coresMin !== null || f.coresMax !== null) && !s.benchmark) return false;
				if (s.benchmark && !inRange(s.benchmark.cores, f.coresMin, f.coresMax)) return false;
				if (f.storageMinTb !== null && s.storageGb < f.storageMinTb * 1000) return false;
				if (f.drive !== 'any' && s.drives[f.drive] === 0) return false;
				if (f.location !== 'all' && f.location !== s.location && f.location !== s.datacenter)
					return false;
				if (f.ecc && !s.ecc) return false;
				if (f.gpu && !s.gpu) return false;
				return true;
			})
			.map((server) => ({ server, monthly: price(server), metric: activeSort.metric(server) }))
			.sort((a, b) => {
				if (a.metric === null || b.metric === null) {
					if (a.metric !== b.metric) return a.metric === null ? 1 : -1;
				} else {
					const diff =
						typeof a.metric === 'number' && typeof b.metric === 'number'
							? a.metric - b.metric
							: String(a.metric).localeCompare(String(b.metric), 'en', { numeric: true });
					if (diff) return diff * direction;
				}
				return a.monthly - b.monthly;
			});
	});

	function resetFilters() {
		search = '';
		filters = defaultFilters();
	}

	// Countdowns and "updated" use a clock that ticks while the page is open.
	let now = $state(Date.now());
	let refreshing = $state(false);

	async function refresh() {
		refreshing = true;
		await invalidateAll();
		refreshing = false;
	}

	onMount(() => {
		const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? '{}');
		if (saved.currency === 'EUR' || saved.currency === 'USD') currency = saved.currency;
		if (countries.some((c) => c.code === saved.country)) country = saved.country;
		if (typeof saved.ipv4 === 'boolean') ipv4 = saved.ipv4;
		preferencesLoaded = true;

		now = Date.now();
		const timer = setInterval(() => (now = Date.now()), 15_000);
		return () => clearInterval(timer);
	});

	$effect(() => {
		const preferences = JSON.stringify({ currency, country, ipv4 });
		if (preferencesLoaded) localStorage.setItem(PREFERENCES_KEY, preferences);
	});

	function formatDuration(ms: number): string {
		const minutes = Math.max(0, Math.floor(ms / 60_000));
		const days = Math.floor(minutes / 1440);
		const hours = Math.floor((minutes % 1440) / 60);
		if (days) return `${days}d ${hours}h`;
		return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
	}
</script>

<svelte:head>
	<title>Hetzner Server Auction - Find the Best Dedicated Server Deals</title>
	<meta
		name="description"
		content="Browse Hetzner's server auction for discounted dedicated servers. Compare CPU performance, RAM, storage, and pricing with advanced filtering and sorting options."
	/>
	<meta
		name="keywords"
		content="hetzner, server auction, dedicated servers, cpu benchmark, server deals, hosting, datacenter"
	/>
	<meta name="author" content="Hetzner Server Auction" />

	<meta property="og:type" content="website" />
	<meta
		property="og:title"
		content="Hetzner Server Auction - Find the Best Dedicated Server Deals"
	/>
	<meta
		property="og:description"
		content="Browse Hetzner's server auction for discounted dedicated servers. Compare CPU performance, RAM, storage, and pricing with advanced filtering and sorting options."
	/>

	<meta name="twitter:card" content="summary" />
	<meta
		name="twitter:title"
		content="Hetzner Server Auction - Find the Best Dedicated Server Deals"
	/>
	<meta
		name="twitter:description"
		content="Browse Hetzner's server auction for discounted dedicated servers. Compare CPU performance, RAM, storage, and pricing with advanced filtering and sorting options."
	/>
</svelte:head>

{#snippet spec(label: string, value: string | number)}
	<div class="flex justify-between gap-2">
		<dt class="opacity-60">{label}</dt>
		<dd class="text-right font-medium">{value}</dd>
	</div>
{/snippet}

{#snippet rangeFilter(legend: string, min: RangeKey, max: RangeKey)}
	<fieldset class="fieldset">
		<legend class="fieldset-legend">{legend}</legend>
		<div class="flex items-center gap-2">
			<label class="input">
				<span class="label">Min</span>
				<input type="number" min="0" bind:value={filters[min]} placeholder="Any" />
			</label>
			<label class="input">
				<span class="label">Max</span>
				<input type="number" min="0" bind:value={filters[max]} placeholder="Any" />
			</label>
		</div>
	</fieldset>
{/snippet}

<div class="min-h-screen bg-base-200 p-4 sm:p-6">
	<div class="mx-auto max-w-7xl">
		<header class="mb-6 flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 class="text-3xl font-bold">Hetzner Server Auction</h1>
				<p class="opacity-70">
					Live offers from Hetzner's
					<a class="link" href="https://www.hetzner.com/sb/" target="_blank" rel="noopener">
						Server Auction</a
					>, with PassMark CPU benchmarks.
				</p>
			</div>
			<div class="flex items-center gap-2 text-sm">
				<span class="opacity-60">
					Updated {now - data.fetchedAt < 60_000
						? 'just now'
						: `${formatDuration(now - data.fetchedAt)} ago`}
				</span>
				<button class="btn btn-ghost btn-sm" onclick={refresh} disabled={refreshing}>
					{#if refreshing}
						<span class="loading loading-spinner loading-xs"></span>
					{/if}
					Refresh
				</button>
			</div>
		</header>

		<div class="card mb-6 bg-base-100 shadow-xl">
			<div class="card-body gap-4">
				<label class="input w-full">
					<svg class="h-4 w-4 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
						/>
					</svg>
					<input
						type="search"
						bind:value={search}
						placeholder="Search CPU, GPU, DDR5, NVMe, datacenter, server ID..."
					/>
				</label>

				<div class="flex flex-wrap items-center justify-between gap-4">
					<div class="flex flex-wrap items-center gap-3">
						<button onclick={() => filterDialog.showModal()} class="btn btn-secondary btn-sm gap-2">
							<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
								/>
							</svg>
							Filters
							{#if activeFilterCount}
								<span class="badge badge-sm">{activeFilterCount}</span>
							{/if}
						</button>
						<span class="badge badge-ghost">
							{results.length} of {data.servers.length} servers
						</span>
					</div>

					<div class="flex flex-wrap items-center gap-2">
						<label class="select select-sm w-auto">
							<span class="label">Sort</span>
							<select
								bind:value={sortBy}
								onchange={(e) => {
									sortOrder = sortOptions.find((o) => o.value === e.currentTarget.value)!.order;
								}}
							>
								{#each sortOptions as option (option.value)}
									<option value={option.value}>{option.label}</option>
								{/each}
							</select>
						</label>
						<button
							onclick={() => (sortOrder = sortOrder === 'asc' ? 'desc' : 'asc')}
							class="btn btn-ghost btn-sm btn-square"
							title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
							aria-label="Toggle sort order"
						>
							{#if sortOrder === 'asc'}
								<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12"
									/>
								</svg>
							{:else}
								<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										d="M3 4h13M3 8h9m-9 4h9m5-4v12m0 0l-4-4m4 4l4-4"
									/>
								</svg>
							{/if}
						</button>
					</div>
				</div>

				<div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-base-300 pt-4">
					<label class="select select-sm w-auto">
						<span class="label">Currency</span>
						<select bind:value={currency}>
							<option value="EUR">EUR €</option>
							<option value="USD">USD $</option>
						</select>
					</label>
					<label class="select select-sm w-auto">
						<span class="label">Tax</span>
						<select bind:value={country}>
							<option value="none">No VAT (business, non-EU)</option>
							{#each countries as c (c.code)}
								<option value={c.code}>{c.flag} {c.name} ({c.vat}%)</option>
							{/each}
						</select>
					</label>
					<label class="label text-sm">
						<input type="checkbox" class="toggle toggle-sm" bind:checked={ipv4} />
						Include IPv4 address
					</label>
				</div>
			</div>
		</div>

		{#if results.length === 0}
			<div class="hero min-h-[400px]">
				<div class="hero-content text-center">
					<div class="max-w-md">
						<h2 class="text-2xl font-bold">No servers found</h2>
						<p class="py-6">Try adjusting your search or filter criteria.</p>
						<button onclick={resetFilters} class="btn btn-primary">Reset all filters</button>
					</div>
				</div>
			</div>
		{:else}
			<div class="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
				{#each results as { server, monthly, metric } (server.id)}
					{@const cpu = server.benchmark}
					<article class="card bg-base-100 shadow-xl">
						<div class="card-body gap-4">
							<div>
								<h2 class="card-title text-lg">
									{server.cpuCount > 1 ? `${server.cpuCount} × ` : ''}{server.cpu}
								</h2>
								<p class="text-sm opacity-60">
									#{server.id} · {locationNames[server.location] ?? server.location} · {server.datacenter}
								</p>
								{#if server.specials.some((s) => s !== 'IPv4')}
									<div class="mt-2 flex flex-wrap gap-1">
										{#each server.specials.filter((s) => s !== 'IPv4') as special (special)}
											<span class="badge badge-soft badge-sm">{special}</span>
										{/each}
									</div>
								{/if}
							</div>

							<div class="flex items-start justify-between gap-4">
								<div>
									<p class="text-2xl font-bold">{formatPrice(monthly, currency)}</p>
									<p class="text-xs opacity-60">
										per month, {vat ? `incl. ${vat}% VAT` : 'excl. VAT'}{ipv4 ? ', incl. IPv4' : ''}
									</p>
									{#if server.setup[currency] > 0}
										<p class="text-xs opacity-60">
											+ {formatPrice(server.setup[currency] * (1 + vat / 100), currency)} setup
										</p>
									{/if}
								</div>
								<div class="text-right">
									<p class="text-sm">
										{formatPrice(hourlyPrice(server, priceOptions), currency, 4)}
									</p>
									<p class="text-xs opacity-60">per hour</p>
								</div>
							</div>
							{#if activeSort.format && typeof metric === 'number'}
								<p class="badge badge-outline badge-sm">{activeSort.format(metric)}</p>
							{/if}

							<section>
								<h3 class="mb-1 font-semibold">CPU</h3>
								{#if cpu}
									<dl class="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
										{@render spec('Cores', `${cpu.cores}C / ${cpu.threads}T`)}
										{@render spec('CPU Mark', cpu.cpuMark.toLocaleString('en-US'))}
										{#if cpu.baseClock}
											{@render spec('Base', `${(cpu.baseClock / 1000).toFixed(2)} GHz`)}
										{/if}
										{#if cpu.singleThread}
											{@render spec('Single thread', cpu.singleThread.toLocaleString('en-US'))}
										{/if}
										{#if cpu.turboClock}
											{@render spec('Turbo', `${(cpu.turboClock / 1000).toFixed(2)} GHz`)}
										{/if}
										{#if cpu.tdp}
											{@render spec('TDP', `${cpu.tdp} W`)}
										{/if}
										{#if cpu.socket}
											{@render spec('Socket', cpu.socket)}
										{/if}
										{#if cpu.released}
											{@render spec('Released', cpu.released)}
										{/if}
									</dl>
									<a
										class="link link-hover mt-1 block text-xs opacity-60"
										href={cpu.url}
										target="_blank"
										rel="noopener"
									>
										{cpu.approximate ? `Closest PassMark match: ${cpu.name}` : 'PassMark benchmark'}
										↗
									</a>
								{:else}
									<p class="text-xs opacity-60">No benchmark data for this CPU.</p>
								{/if}
							</section>

							<section>
								<h3 class="mb-1 font-semibold">Memory</h3>
								<p class="text-sm">{server.ramGb} GB{server.ecc ? ' ECC' : ''}</p>
							</section>

							<section>
								<h3 class="mb-1 font-semibold">Storage</h3>
								{#each server.disks as disk (disk.label)}
									<p class="text-sm">{disk.count > 1 ? `${disk.count} × ` : ''}{disk.label}</p>
								{/each}
								{#if server.disks.reduce((count, disk) => count + disk.count, 0) > 1}
									<p class="text-xs opacity-60">
										{server.storageGb >= 1000
											? `${+(server.storageGb / 1000).toFixed(2)} TB`
											: `${server.storageGb} GB`} total
									</p>
								{/if}
							</section>

							{#if server.gpu}
								<section>
									<h3 class="mb-1 font-semibold">GPU</h3>
									<p class="text-sm">{server.gpu}</p>
								</section>
							{/if}

							<section>
								<h3 class="mb-1 font-semibold">Network</h3>
								<p class="text-sm">
									{server.bandwidthMbit / 1000} Gbit/s, {server.traffic} traffic
								</p>
							</section>

							<details class="text-xs">
								<summary class="cursor-pointer opacity-60">Hardware details</summary>
								<ul class="mt-1 space-y-0.5">
									{#each server.details as line}
										<li>{line}</li>
									{/each}
								</ul>
							</details>

							<div
								class="card-actions mt-auto items-center justify-between border-t border-base-300 pt-4"
							>
								<span class="text-xs opacity-70">
									{#if server.fixedPrice}
										Fixed price
									{:else if server.nextReduceAt > now}
										Price drops in {formatDuration(server.nextReduceAt - now)}
									{:else}
										Price drop due, refresh for the new price
									{/if}
								</span>
								<form
									method="post"
									action="https://robot.hetzner.com/order/marketConfirm"
									target="_blank"
								>
									<input type="hidden" name="id" value={server.id} />
									<input type="hidden" name="server_id" value={server.id} />
									<input type="hidden" name="culture" value="en_GB" />
									<input type="hidden" name="ip[1266]" value={ipv4 ? 1 : 0} />
									<input type="hidden" name="currency" value={currency} />
									<button class="btn btn-primary btn-sm">Order on Hetzner</button>
								</form>
							</div>
						</div>
					</article>
				{/each}
			</div>
		{/if}

		<footer class="mt-10 text-center text-xs opacity-60">
			Not affiliated with Hetzner Online GmbH. Prices and availability can change before you order;
			Hetzner's checkout is authoritative. CPU benchmarks from
			<a class="link" href="https://www.cpubenchmark.net/" target="_blank" rel="noopener"
				>PassMark</a
			>.
		</footer>
	</div>
</div>

<dialog bind:this={filterDialog} class="modal">
	<div class="modal-box w-11/12 max-w-2xl">
		<h2 class="mb-2 text-lg font-bold">Filters</h2>

		<div class="grid gap-x-6 md:grid-cols-2">
			{@render rangeFilter(`Monthly price (${currency}, as shown)`, 'priceMin', 'priceMax')}
			{@render rangeFilter('RAM (GB)', 'ramMin', 'ramMax')}
			{@render rangeFilter('CPU cores', 'coresMin', 'coresMax')}

			<fieldset class="fieldset">
				<legend class="fieldset-legend">Storage</legend>
				<div class="flex items-center gap-2">
					<label class="input">
						<span class="label">Min TB</span>
						<input
							type="number"
							min="0"
							step="0.5"
							bind:value={filters.storageMinTb}
							placeholder="Any"
						/>
					</label>
					<select class="select" bind:value={filters.drive} aria-label="Drive type">
						<option value="any">Any drives</option>
						<option value="nvme">With NVMe SSD</option>
						<option value="sata">With SATA SSD</option>
						<option value="hdd">With HDD</option>
					</select>
				</div>
			</fieldset>

			<fieldset class="fieldset">
				<legend class="fieldset-legend">Location</legend>
				<select class="select w-full" bind:value={filters.location} aria-label="Location">
					<option value="all">All locations</option>
					{#each locationOptions as group (group.location)}
						<optgroup label={group.label}>
							<option value={group.location}>All of {group.label}</option>
							{#each group.datacenters as dc (dc)}
								<option value={dc}>{dc}</option>
							{/each}
						</optgroup>
					{/each}
				</select>
			</fieldset>

			<fieldset class="fieldset">
				<legend class="fieldset-legend">Features</legend>
				<label class="label">
					<input type="checkbox" class="checkbox checkbox-sm" bind:checked={filters.ecc} />
					ECC memory
				</label>
				<label class="label">
					<input type="checkbox" class="checkbox checkbox-sm" bind:checked={filters.gpu} />
					GPU
				</label>
			</fieldset>
		</div>

		<div class="modal-action">
			<form method="dialog" class="flex gap-2">
				<button type="button" onclick={resetFilters} class="btn btn-outline">Reset</button>
				<button class="btn btn-primary">Show {results.length} servers</button>
			</form>
		</div>
	</div>
	<form method="dialog" class="modal-backdrop">
		<button>close</button>
	</form>
</dialog>
