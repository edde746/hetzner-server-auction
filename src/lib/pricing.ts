import type { Currency, Server } from './types';

/**
 * Standard VAT rates. Hetzner charges consumers in the EU the VAT of their country; businesses
 * with a VAT ID and customers elsewhere usually pay none.
 */
export const countries = [
	{ code: 'AT', name: 'Austria', flag: '🇦🇹', vat: 20 },
	{ code: 'BE', name: 'Belgium', flag: '🇧🇪', vat: 21 },
	{ code: 'BG', name: 'Bulgaria', flag: '🇧🇬', vat: 20 },
	{ code: 'CA', name: 'Canada (avg. HST)', flag: '🇨🇦', vat: 13 },
	{ code: 'HR', name: 'Croatia', flag: '🇭🇷', vat: 25 },
	{ code: 'CY', name: 'Cyprus', flag: '🇨🇾', vat: 19 },
	{ code: 'CZ', name: 'Czechia', flag: '🇨🇿', vat: 21 },
	{ code: 'DK', name: 'Denmark', flag: '🇩🇰', vat: 25 },
	{ code: 'EE', name: 'Estonia', flag: '🇪🇪', vat: 24 },
	{ code: 'FI', name: 'Finland', flag: '🇫🇮', vat: 25.5 },
	{ code: 'FR', name: 'France', flag: '🇫🇷', vat: 20 },
	{ code: 'DE', name: 'Germany', flag: '🇩🇪', vat: 19 },
	{ code: 'GR', name: 'Greece', flag: '🇬🇷', vat: 24 },
	{ code: 'HU', name: 'Hungary', flag: '🇭🇺', vat: 27 },
	{ code: 'IE', name: 'Ireland', flag: '🇮🇪', vat: 23 },
	{ code: 'IT', name: 'Italy', flag: '🇮🇹', vat: 22 },
	{ code: 'LV', name: 'Latvia', flag: '🇱🇻', vat: 21 },
	{ code: 'LT', name: 'Lithuania', flag: '🇱🇹', vat: 21 },
	{ code: 'LU', name: 'Luxembourg', flag: '🇱🇺', vat: 17 },
	{ code: 'MT', name: 'Malta', flag: '🇲🇹', vat: 18 },
	{ code: 'NL', name: 'Netherlands', flag: '🇳🇱', vat: 21 },
	{ code: 'NO', name: 'Norway', flag: '🇳🇴', vat: 25 },
	{ code: 'PL', name: 'Poland', flag: '🇵🇱', vat: 23 },
	{ code: 'PT', name: 'Portugal', flag: '🇵🇹', vat: 23 },
	{ code: 'RO', name: 'Romania', flag: '🇷🇴', vat: 21 },
	{ code: 'SK', name: 'Slovakia', flag: '🇸🇰', vat: 23 },
	{ code: 'SI', name: 'Slovenia', flag: '🇸🇮', vat: 22 },
	{ code: 'ES', name: 'Spain', flag: '🇪🇸', vat: 21 },
	{ code: 'SE', name: 'Sweden', flag: '🇸🇪', vat: 25 },
	{ code: 'CH', name: 'Switzerland', flag: '🇨🇭', vat: 8.1 },
	{ code: 'GB', name: 'United Kingdom', flag: '🇬🇧', vat: 20 },
	{ code: 'US', name: 'United States (avg. sales tax)', flag: '🇺🇸', vat: 8.5 }
];

export interface PriceOptions {
	currency: Currency;
	/** Percent. */
	vat: number;
	/** Hetzner adds a paid IPv4 address by default; without it the server is IPv6-only. */
	ipv4: boolean;
}

export function monthlyPrice(server: Server, { currency, vat, ipv4 }: PriceOptions): number {
	return (server.monthly[currency] + (ipv4 ? server.ipv4Monthly[currency] : 0)) * (1 + vat / 100);
}

export function hourlyPrice(server: Server, { currency, vat, ipv4 }: PriceOptions): number {
	return (server.hourly[currency] + (ipv4 ? server.ipv4Hourly[currency] : 0)) * (1 + vat / 100);
}

const priceFormats = new Map<string, Intl.NumberFormat>();

export function formatPrice(value: number, currency: Currency, decimals = 2): string {
	const key = `${currency}${decimals}`;
	let format = priceFormats.get(key);
	if (!format) {
		format = new Intl.NumberFormat('en-US', {
			style: 'currency',
			currency,
			minimumFractionDigits: decimals,
			maximumFractionDigits: decimals
		});
		priceFormats.set(key, format);
	}
	return format.format(value);
}
