<script>
	const { data } = $props();

	let searchQuery = $state('');
	let priceRange = $state([0, 1000]);
	let ramRange = $state([0, 512]);
	let coreRange = $state([0, 64]);
	let datacenterFilter = $state('all');
	let sortBy = $state('price');
	let sortOrder = $state('asc');
	let selectedCountry = $state('none'); // Default to no VAT

	// Generate datacenter options from available servers
	const datacenterOptions = $derived.by(() => {
		const datacenters = new Set(data.servers.map((server) => server.datacenter));
		return [
			{ value: 'all', label: 'All Datacenters' },
			...Array.from(datacenters)
				.sort()
				.map((dc) => ({
					value: dc,
					label: dc
				}))
		];
	});

	const sortOptions = [
		{ value: 'price', label: 'Price' },
		{ value: 'ram', label: 'RAM Size' },
		{ value: 'cpumark', label: 'CPU Performance' },
		{ value: 'thread', label: 'Single Thread Perf' },
		{ value: 'price_per_cpumark', label: 'Price/Multi-Thread' },
		{ value: 'price_per_thread', label: 'Price/Single-Thread' },
		{ value: 'price_per_ram_gb', label: 'Price/RAM GB' },
		{ value: 'price_per_storage_gb', label: 'Price/Storage GB' },
		{ value: 'cores', label: 'CPU Cores' },
		{ value: 'datacenter', label: 'Datacenter' }
	];

	// VAT/Tax rates by country (as of 2024)
	const vatRates = {
		DE: 19, // Germany
		FR: 20, // France
		IT: 22, // Italy
		ES: 21, // Spain
		NL: 21, // Netherlands
		AT: 20, // Austria
		BE: 21, // Belgium
		PL: 23, // Poland
		CZ: 21, // Czech Republic
		DK: 25, // Denmark
		FI: 24, // Finland
		SE: 25, // Sweden
		NO: 25, // Norway
		CH: 7.7, // Switzerland
		US: 8.5, // United States (average)
		GB: 20, // United Kingdom
		CA: 13, // Canada (average HST)
		IE: 23, // Ireland
		PT: 23, // Portugal
		LU: 17 // Luxembourg
	};

	const countryOptions = [
		{ code: 'none', label: 'No VAT (Excl. Tax)', flag: '💰' },
		{ code: 'DE', label: 'Germany', flag: '🇩🇪' },
		{ code: 'FR', label: 'France', flag: '🇫🇷' },
		{ code: 'IT', label: 'Italy', flag: '🇮🇹' },
		{ code: 'ES', label: 'Spain', flag: '🇪🇸' },
		{ code: 'NL', label: 'Netherlands', flag: '🇳🇱' },
		{ code: 'AT', label: 'Austria', flag: '🇦🇹' },
		{ code: 'BE', label: 'Belgium', flag: '🇧🇪' },
		{ code: 'PL', label: 'Poland', flag: '🇵🇱' },
		{ code: 'CZ', label: 'Czech Republic', flag: '🇨🇿' },
		{ code: 'DK', label: 'Denmark', flag: '🇩🇰' },
		{ code: 'FI', label: 'Finland', flag: '🇫🇮' },
		{ code: 'SE', label: 'Sweden', flag: '🇸🇪' },
		{ code: 'NO', label: 'Norway', flag: '🇳🇴' },
		{ code: 'CH', label: 'Switzerland', flag: '🇨🇭' },
		{ code: 'US', label: 'United States', flag: '🇺🇸' },
		{ code: 'GB', label: 'United Kingdom', flag: '🇬🇧' },
		{ code: 'CA', label: 'Canada', flag: '🇨🇦' },
		{ code: 'IE', label: 'Ireland', flag: '🇮🇪' },
		{ code: 'PT', label: 'Portugal', flag: '🇵🇹' },
		{ code: 'LU', label: 'Luxembourg', flag: '🇱🇺' }
	];

	// Calculate price with VAT
	function calculateVATPrice(basePrice, countryCode) {
		if (countryCode === 'none') return basePrice;

		const vatRate = vatRates[countryCode] || 0;
		return basePrice * (1 + vatRate / 100);
	}

	// Get VAT rate for display
	function getVATRate(countryCode) {
		if (countryCode === 'none') return 0;
		return vatRates[countryCode] || 0;
	}

	// Convert MHz to GHz for better readability
	function formatFrequency(mhz) {
		const frequency = parseInt(mhz);
		if (frequency >= 1000) {
			return `${(frequency / 1000).toFixed(2)} GHz`;
		}
		return `${frequency} MHz`;
	}

	// Memoize search query for performance
	const searchLower = $derived(searchQuery.toLowerCase());

	const filteredAndSortedServers = $derived.by(() => {
		let filtered = data.servers.filter((server) => {
			// Search filter - early return for better performance
			if (searchQuery !== '') {
				const matchesSearch =
					server.name.toLowerCase().includes(searchLower) ||
					server.cpu.toLowerCase().includes(searchLower) ||
					server.datacenter.toLowerCase().includes(searchLower);
				if (!matchesSearch) return false;
			}

			// Price filter - most selective first for early returns
			if (server.price < priceRange[0] || server.price > priceRange[1]) return false;

			// RAM filter
			if (server.ram_size < ramRange[0] || server.ram_size > ramRange[1]) return false;

			// Core filter
			if (server.cpuInfo) {
				const cores = parseInt(server.cpuInfo.cores) || 0;
				if (cores < coreRange[0] || cores > coreRange[1]) return false;
			} else if (coreRange[0] > 0) {
				// If no CPU info and minimum cores required, filter out
				return false;
			}

			// Datacenter filter
			if (datacenterFilter !== 'all' && server.datacenter !== datacenterFilter) return false;

			return true;
		});

		// Sort
		filtered.sort((a, b) => {
			let aValue, bValue;

			switch (sortBy) {
				case 'price':
					aValue = calculateVATPrice(a.price, selectedCountry);
					bValue = calculateVATPrice(b.price, selectedCountry);
					break;
				case 'ram':
					aValue = a.ram_size;
					bValue = b.ram_size;
					break;
				case 'cpumark':
					aValue = a.cpuInfo ? parseInt(a.cpuInfo.cpumark.replace(',', '')) || 0 : 0;
					bValue = b.cpuInfo ? parseInt(b.cpuInfo.cpumark.replace(',', '')) || 0 : 0;
					break;
				case 'thread':
					aValue = a.cpuInfo ? parseInt(a.cpuInfo.thread.replace(',', '')) || 0 : 0;
					bValue = b.cpuInfo ? parseInt(b.cpuInfo.thread.replace(',', '')) || 0 : 0;
					break;
				case 'price_per_cpumark':
					// Lower price per performance is better, so we want ascending to show best value first
					const aPriceForCpumark = calculateVATPrice(a.price, selectedCountry);
					const bPriceForCpumark = calculateVATPrice(b.price, selectedCountry);
					aValue =
						a.cpuInfo && parseInt(a.cpuInfo.cpumark.replace(',', '')) > 0
							? aPriceForCpumark / parseInt(a.cpuInfo.cpumark.replace(',', ''))
							: Infinity;
					bValue =
						b.cpuInfo && parseInt(b.cpuInfo.cpumark.replace(',', '')) > 0
							? bPriceForCpumark / parseInt(b.cpuInfo.cpumark.replace(',', ''))
							: Infinity;
					break;
				case 'price_per_thread':
					// Lower price per performance is better, so we want ascending to show best value first
					const aPriceForThread = calculateVATPrice(a.price, selectedCountry);
					const bPriceForThread = calculateVATPrice(b.price, selectedCountry);
					aValue =
						a.cpuInfo && parseInt(a.cpuInfo.thread.replace(',', '')) > 0
							? aPriceForThread / parseInt(a.cpuInfo.thread.replace(',', ''))
							: Infinity;
					bValue =
						b.cpuInfo && parseInt(b.cpuInfo.thread.replace(',', '')) > 0
							? bPriceForThread / parseInt(b.cpuInfo.thread.replace(',', ''))
							: Infinity;
					break;
				case 'price_per_ram_gb':
					// Lower price per GB is better
					const aPriceForRam = calculateVATPrice(a.price, selectedCountry);
					const bPriceForRam = calculateVATPrice(b.price, selectedCountry);
					aValue = a.ram_size > 0 ? aPriceForRam / a.ram_size : Infinity;
					bValue = b.ram_size > 0 ? bPriceForRam / b.ram_size : Infinity;
					break;
				case 'price_per_storage_gb':
					// Lower price per GB is better
					const aPriceForStorage = calculateVATPrice(a.price, selectedCountry);
					const bPriceForStorage = calculateVATPrice(b.price, selectedCountry);
					aValue = a.hdd_size > 0 ? aPriceForStorage / a.hdd_size : Infinity;
					bValue = b.hdd_size > 0 ? bPriceForStorage / b.hdd_size : Infinity;
					break;
				case 'cores':
					aValue = a.cpuInfo ? parseInt(a.cpuInfo.cores) : 0;
					bValue = b.cpuInfo ? parseInt(b.cpuInfo.cores) : 0;
					break;
				case 'datacenter':
					aValue = a.datacenter;
					bValue = b.datacenter;
					return sortOrder === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
				default:
					aValue = a.price;
					bValue = b.price;
			}

			return sortOrder === 'asc' ? aValue - bValue : bValue - aValue;
		});

		return filtered;
	});

	function resetFilters() {
		searchQuery = '';
		priceRange = [0, 1000];
		ramRange = [0, 512];
		coreRange = [0, 64];
		datacenterFilter = 'all';
		sortBy = 'price';
		sortOrder = 'asc';
		selectedCountry = 'none';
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

	<meta name="twitter:card" content="summary_large_image" />
	<meta
		name="twitter:title"
		content="Hetzner Server Auction - Find the Best Dedicated Server Deals"
	/>
	<meta
		name="twitter:description"
		content="Browse Hetzner's server auction for discounted dedicated servers. Compare CPU performance, RAM, storage, and pricing with advanced filtering and sorting options."
	/>
</svelte:head>

<div class="min-h-screen bg-base-200 p-6">
	<div class="mx-auto max-w-7xl">
		<div class="flex items-center justify-between mb-8">
			<h1 class="text-3xl font-bold">Hetzner Server Auction</h1>

			<!-- VAT Selector -->
			<div class="flex items-center gap-2">
				<span class="text-sm opacity-70">Tax:</span>
				<select bind:value={selectedCountry} class="select select-bordered select-sm">
					{#each countryOptions as country}
						<option value={country.code}>{country.flag} {country.label}</option>
					{/each}
				</select>
				{#if selectedCountry !== 'none'}
					<span class="badge badge-outline text-xs">({getVATRate(selectedCountry)}%)</span>
				{/if}
			</div>
		</div>

		<!-- Search and Filter Controls -->
		<div class="card bg-base-100 shadow-xl mb-8">
			<div class="card-body">
				<!-- Search Bar -->
				<div class="form-control mb-4">
					<div class="input-group">
						<input
							type="text"
							bind:value={searchQuery}
							placeholder="Search servers, CPUs, or datacenters..."
							class="input input-bordered w-full"
						/>
					</div>
				</div>

				<!-- Filter Toggle and Sort -->
				<div class="flex flex-wrap items-center justify-between gap-4">
					<div class="flex items-center gap-4">
						<button
							onclick={() => document.getElementById('filter_modal').showModal()}
							class="btn btn-secondary btn-sm gap-2"
						>
							<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
								/>
							</svg>
							Filters
						</button>

						<div class="badge badge-ghost">
							{filteredAndSortedServers.length} of {data.servers.length} servers
						</div>
					</div>

					<div class="form-control">
						<label class="label">
							<span class="label-text">Sort by:</span>
						</label>
						<div class="flex items-center gap-2">
							<select bind:value={sortBy} class="select select-bordered select-sm">
								{#each sortOptions as option}
									<option value={option.value}>{option.label}</option>
								{/each}
							</select>
							<button
								onclick={() => (sortOrder = sortOrder === 'asc' ? 'desc' : 'asc')}
								class="btn btn-ghost btn-sm btn-square"
								title="Toggle sort order"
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
				</div>
			</div>
		</div>

		{#if filteredAndSortedServers.length === 0}
			<div class="hero min-h-[400px]">
				<div class="hero-content text-center">
					<div class="max-w-md">
						<div class="mx-auto mb-4 h-16 w-16 opacity-50">
							<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" class="h-full w-full">
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M9.172 16.172a4 4 0 015.656 0M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
								/>
							</svg>
						</div>
						<h1 class="text-2xl font-bold">No servers found</h1>
						<p class="py-6">Try adjusting your search or filter criteria.</p>
						<button onclick={resetFilters} class="btn btn-primary">Reset all filters</button>
					</div>
				</div>
			</div>
		{:else}
			<div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
				{#each filteredAndSortedServers as server (server.id)}
					<div class="card bg-base-100 shadow-xl">
						<div class="card-body">
							<!-- Server Header -->
							<div class="card-title">
								<div>
									<h3 class="text-lg font-bold">{server.name}</h3>
									<p class="text-sm opacity-60">{server.datacenter_hr}</p>
								</div>
							</div>

							<!-- Price -->
							<div class="flex items-center justify-between mb-4">
								<div>
									{#if selectedCountry !== 'none'}
										<p class="text-2xl font-bold">
											€{calculateVATPrice(server.price, selectedCountry).toFixed(2)}
										</p>
										<p class="text-sm opacity-60">per month (incl. VAT)</p>
										<p class="text-xs opacity-40">€{server.price.toFixed(2)} excl. VAT</p>
									{:else}
										<p class="text-2xl font-bold">€{server.price}</p>
										<p class="text-sm opacity-60">per month (excl. VAT)</p>
									{/if}
								</div>
								<div class="text-right">
									{#if selectedCountry !== 'none'}
										<p class="text-sm">
											€{calculateVATPrice(server.hourly_price, selectedCountry).toFixed(4)}
										</p>
										<p class="text-xs opacity-60">per hour (incl. VAT)</p>
										<p class="text-xs opacity-40">€{server.hourly_price.toFixed(4)} excl.</p>
									{:else}
										<p class="text-sm">€{server.hourly_price}</p>
										<p class="text-xs opacity-60">per hour (excl. VAT)</p>
									{/if}
								</div>
							</div>

							<!-- CPU Information -->
							<div class="mb-4">
								<h4 class="mb-2 font-semibold">CPU</h4>
								<p class="text-sm font-semibold mb-2">{server.cpu}</p>
								{#if server.cpuInfo}
									<div class="grid grid-cols-2 gap-2 text-xs">
										<div>
											<span class="opacity-60">Cores:</span>
											<span class="font-medium">{server.cpuInfo.cores}</span>
										</div>
										<div>
											<span class="opacity-60">Speed:</span>
											<span class="font-medium">{formatFrequency(server.cpuInfo.speed)}</span>
										</div>
										{#if server.cpuInfo.turbo !== 'NA'}
											<div>
												<span class="opacity-60">Turbo:</span>
												<span class="font-medium">{formatFrequency(server.cpuInfo.turbo)}</span>
											</div>
										{/if}
										{#if server.cpuInfo.cpumark}
											<div>
												<span class="opacity-60">CPUMark:</span>
												<span class="font-medium">{server.cpuInfo.cpumark}</span>
											</div>
										{/if}
										{#if server.cpuInfo.thread}
											<div>
												<span class="opacity-60">Single Thread:</span>
												<span class="font-medium">{server.cpuInfo.thread}</span>
											</div>
										{/if}
										{#if server.cpuInfo.tdp !== 'NA'}
											<div>
												<span class="opacity-60">TDP:</span>
												<span class="font-medium">{server.cpuInfo.tdp}W</span>
											</div>
										{/if}
										<div>
											<span class="opacity-60">Socket:</span>
											<span class="font-medium">{server.cpuInfo.socket}</span>
										</div>
										{#if server.cpuInfo.date}
											<div>
												<span class="opacity-60">Release:</span>
												<span class="font-medium">{server.cpuInfo.date}</span>
											</div>
										{/if}
									</div>
								{/if}
							</div>

							<!-- RAM -->
							<div class="mb-4">
								<h4 class="mb-1 font-semibold">Memory</h4>
								<p class="text-sm">{server.ram_size} GB RAM</p>
								{#if server.is_ecc}
									<span class="badge badge-info badge-sm">ECC</span>
								{/if}
							</div>

							<!-- Storage -->
							<div class="mb-4">
								<h4 class="mb-1 font-semibold">Storage</h4>
								<div class="space-y-1">
									{#each server.hdd_hr as disk}
										<p class="text-sm">{disk}</p>
									{/each}
								</div>
							</div>

							<!-- Network -->
							<div class="mb-4">
								<h4 class="mb-1 font-semibold">Network</h4>
								<p class="text-sm">{server.bandwidth / 1000} Gbit/s</p>
								<p class="text-xs opacity-60">{server.traffic} traffic</p>
							</div>

							<!-- Specials -->
							{#if server.specials.length > 0}
								<div class="mb-4">
									<h4 class="mb-2 font-semibold">Features</h4>
									<div class="flex flex-wrap gap-1">
										{#each server.specials as special}
											<span class="badge badge-outline badge-sm">{special}</span>
										{/each}
									</div>
								</div>
							{/if}

							<!-- Next Price Reduction -->
							{#if server.next_reduce_hr}
								<div class="divider"></div>
								<div class="alert alert-warning py-2">
									<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											stroke-width="2"
											d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
										/>
									</svg>
									<span class="text-xs">
										Next price reduction in {Math.floor(server.next_reduce / 3600)}h {Math.floor(
											(server.next_reduce % 3600) / 60
										)}m
									</span>
								</div>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>

<!-- Filter Modal -->
<dialog id="filter_modal" class="modal">
	<div class="modal-box w-11/12 max-w-2xl">
		<h3 class="text-lg font-bold mb-4">Filter Options</h3>

		<div class="grid gap-6 md:grid-cols-2">
			<!-- Price Range -->
			<div class="form-control">
				<label class="label">
					<span class="label-text">Price Range (€)</span>
				</label>
				<div class="flex items-center gap-2">
					<input
						type="number"
						bind:value={priceRange[0]}
						placeholder="Min"
						class="input input-bordered w-full"
					/>
					<span>-</span>
					<input
						type="number"
						bind:value={priceRange[1]}
						placeholder="Max"
						class="input input-bordered w-full"
					/>
				</div>
			</div>

			<!-- RAM Range -->
			<div class="form-control">
				<label class="label">
					<span class="label-text">RAM Size (GB)</span>
				</label>
				<div class="flex items-center gap-2">
					<input
						type="number"
						bind:value={ramRange[0]}
						placeholder="Min"
						class="input input-bordered w-full"
					/>
					<span>-</span>
					<input
						type="number"
						bind:value={ramRange[1]}
						placeholder="Max"
						class="input input-bordered w-full"
					/>
				</div>
			</div>

			<!-- CPU Cores Range -->
			<div class="form-control">
				<label class="label">
					<span class="label-text">CPU Cores</span>
				</label>
				<div class="flex items-center gap-2">
					<input
						type="number"
						bind:value={coreRange[0]}
						placeholder="Min"
						class="input input-bordered w-full"
					/>
					<span>-</span>
					<input
						type="number"
						bind:value={coreRange[1]}
						placeholder="Max"
						class="input input-bordered w-full"
					/>
				</div>
			</div>

			<!-- Datacenter Filter -->
			<div class="form-control">
				<label class="label">
					<span class="label-text">Datacenter</span>
				</label>
				<select bind:value={datacenterFilter} class="select select-bordered">
					{#each datacenterOptions as option}
						<option value={option.value}>{option.label}</option>
					{/each}
				</select>
			</div>
		</div>

		<div class="modal-action">
			<form method="dialog" class="flex gap-2">
				<button type="button" onclick={resetFilters} class="btn btn-outline">
					Reset Filters
				</button>
				<button class="btn btn-primary">Apply Filters</button>
			</form>
		</div>
	</div>
	<form method="dialog" class="modal-backdrop">
		<button>close</button>
	</form>
</dialog>
