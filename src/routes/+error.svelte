<script lang="ts">
	import { page } from '$app/state';
</script>

<svelte:head>
	<title>Error {page.status} - Hetzner Server Auction</title>
</svelte:head>

<div class="hero min-h-screen bg-base-200">
	<div class="hero-content text-center">
		<div class="max-w-md">
			<h1 class="text-4xl font-bold">{page.status}</h1>
			<p class="py-6">{page.error?.message}</p>
			<div class="flex justify-center gap-2">
				<a href="/" class="btn btn-primary" data-sveltekit-reload>Try again</a>
				<a href="https://www.hetzner.com/sb/" class="btn btn-ghost" rel="noopener">
					Open Hetzner's auction
				</a>
			</div>
		</div>
	</div>
</div>
