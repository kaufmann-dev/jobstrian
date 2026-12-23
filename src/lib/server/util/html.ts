import { selectAll } from 'css-select';
import type { AnyNode, Element } from 'domhandler';
import { DomUtils, parseDocument } from 'htmlparser2';

export { parseDocument as parseHtml };

/** All descendants of `root` that match a CSS selector, in document order. */
export function queryAll(root: AnyNode, selector: string): Element[] {
	return selectAll<AnyNode, Element>(selector, root);
}

/** Trimmed text content of a node, or an empty string when there is none. */
export function textOf(node: AnyNode | undefined): string {
	return node ? DomUtils.textContent(node).trim() : '';
}

/** Max characters of cleaned description we keep; the rank prompt slices further. */
const MAX_DESCRIPTION_CHARS = 8000;

/**
 * Convert an HTML (or plain-text) job description into normalized plain text:
 * replace tags with spaces (so block boundaries never merge adjacent words),
 * decode HTML entities, collapse whitespace, trim, and cap length. Idempotent
 * for text that contains no markup.
 */
export function htmlToText(html: string): string {
	const withoutTags = html.replace(/<[^>]+>/g, ' ');
	const decoded = DomUtils.textContent(parseDocument(withoutTags));
	return decoded.replace(/\s+/g, ' ').trim().slice(0, MAX_DESCRIPTION_CHARS);
}
