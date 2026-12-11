import { error } from '@sveltejs/kit';
import { AUCTION_DATA_URL, toServer, type RawAuctionData } from '$lib/server/hetzner';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, setHeaders }) => {
	const res = await fetch(AUCTION_DATA_URL);
	if (!res.ok) error(502, `Hetzner's auction data is unavailable (HTTP ${res.status}).`);
	const { server }: RawAuctionData = await res.json();

	// Hetzner refreshes the feed about once a minute; let the CDN share responses for as long.
	setHeaders({ 'cache-control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=300' });

	return { servers: server.map(toServer), fetchedAt: Date.now() };
};
