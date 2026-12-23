import { bumpFailure, toFailureReasons } from '../../run-failures';
import type { RunPhaseFailureReason } from '../../db/schema';
import { type RetryObserver } from '../../util/retry';
import { fetchText } from '../../util/http';
import { htmlToText, parseHtml, queryAll, textOf } from '../../util/html';
import { rethrowIfAbort } from '../abort';
import type { ProfileQuery, RawListing, ScrapeResult, SourceAdapter } from '../types';
import { detailPageGone } from './liveness';
import { matchLocation } from './location';

/** Find a JobPosting object inside a JSON-LD value (object, array, or @graph). */
function findJobPosting(node: unknown): { description?: string } | null {
	if (Array.isArray(node)) {
		for (const item of node) {
			const found = findJobPosting(item);
			if (found) return found;
		}
		return null;
	}
	if (node && typeof node === 'object') {
		const obj = node as Record<string, unknown>;
		if (obj['@type'] === 'JobPosting') return obj as { description?: string };
		if (Array.isArray(obj['@graph'])) return findJobPosting(obj['@graph']);
	}
	return null;
}

interface ParsedItem {
	externalId: string;
	url: string;
	title: string;
	company?: string;
	locationParts: string[];
}

function slugify(keyword: string): string {
	return keyword
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

function parse(html: string): ParsedItem[] {
	const out: ParsedItem[] = [];
	for (const item of queryAll(parseHtml(html), '.m-jobsListItem')) {
		const link = queryAll(item, 'a.m-jobsListItem__titleLink')[0];
		const href = link?.attribs.href;
		if (!href) continue;
		const idMatch = href.match(/\/jobs\/(\d+)/);
		if (!idMatch) continue;
		const title = textOf(link);
		if (!title) continue;
		const company = textOf(queryAll(item, '.m-jobsListItem__companyName')[0]);
		const locationParts = queryAll(item, '.m-jobsListItem__location').map(textOf).filter(Boolean);
		out.push({
			externalId: idMatch[1],
			url: href.startsWith('http') ? href : `https://www.karriere.at${href}`,
			title,
			company: company || undefined,
			locationParts
		});
	}
	return out;
}

export const karriere: SourceAdapter = {
	id: 'karriere',
	label: 'karriere.at',
	async fetchDescription(
		url: string,
		signal?: AbortSignal,
		onRetry?: RetryObserver
	): Promise<string | null> {
		const html = await fetchText(url, {
			timeoutMs: 20_000,
			headers: { 'accept-language': 'de-AT,de;q=0.9' },
			signal,
			onRetry
		});
		for (const el of queryAll(parseHtml(html), 'script[type="application/ld+json"]')) {
			let parsed: unknown;
			try {
				parsed = JSON.parse(textOf(el));
			} catch {
				continue;
			}
			const posting = findJobPosting(parsed);
			if (posting?.description) return htmlToText(posting.description);
		}
		return null;
	},
	// Removed karriere.at jobs answer 404 on their /jobs/<id> detail route.
	async isListingGone(
		url: string,
		signal?: AbortSignal,
		onRetry?: RetryObserver
	): Promise<boolean> {
		return detailPageGone(
			url,
			(finalUrl) => /^\/jobs\/\d+/.test(finalUrl.pathname),
			signal,
			onRetry
		);
	},
	async search(
		profile: ProfileQuery,
		signal?: AbortSignal,
		onRetry?: RetryObserver
	): Promise<ScrapeResult> {
		const byId = new Map<string, RawListing>();
		let complete = true;
		const reasons = new Map<string, RunPhaseFailureReason>();
		for (const locationName of profile.locations) {
			const loc = slugify(locationName);
			if (!loc) continue;
			for (const keyword of profile.keywords) {
				if (signal?.aborted) throw signal.reason;
				try {
					const url = `https://www.karriere.at/jobs/${slugify(keyword)}/${loc}`;
					const html = await fetchText(url, {
						timeoutMs: 20_000,
						headers: { 'accept-language': 'de-AT,de;q=0.9' },
						signal,
						onRetry
					});
					for (const { locationParts, ...item } of parse(html)) {
						const match = matchLocation(locationParts, profile.locations, ', ');
						if (!match) continue;
						byId.set(item.externalId, {
							...item,
							location: match.location,
							discoveryKeyword: keyword,
							discoveryCity: match.city
						});
					}
				} catch (err) {
					rethrowIfAbort(err, signal);
					complete = false;
					bumpFailure(reasons, err);
					console.error(`[karriere] "${keyword}" in "${locationName}" fehlgeschlagen:`, err);
				}
			}
		}
		return { listings: [...byId.values()], complete, failureReasons: toFailureReasons(reasons) };
	}
};
