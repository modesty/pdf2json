// A small XML parser with the subset of the DOM API that PDF.js metadata and PTIXmlParser need.
// It never throws: invalid XML gives an incomplete document, and must not stop the PDF from being parsed

// Tokens: comment, CDATA (1), processing instruction, declaration, end tag (2), start tag (3: name, 4: attributes), text (5).
// A section without an end runs to the end of the input
const kTokens =
	/<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)|<\?[\s\S]*?(?:\?>|$)|<![^>]*>|<\/([^\s<>]+)\s*>|<([^\s<>/]+)((?:"[^"<]*"|'[^'<]*'|[^<>"'])*)>|([^<]+)/g;
const kAttributes = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const kEntities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeEntities(str) {
	return str.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (entity, hex, dec, name) => {
		if (name) return kEntities[name.toLowerCase()];
		const code = hex ? parseInt(hex, 16) : parseInt(dec, 10);
		return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
	});
}

class Node {
	childNodes = [];
	nextSibling = null;

	constructor(nodeName) {
		this.nodeName = nodeName;
	}

	get firstChild() {
		return this.childNodes[0] ?? null;
	}

	hasChildNodes() {
		return this.childNodes.length > 0;
	}

	appendChild(node) {
		const last = this.childNodes.at(-1);
		if (last) last.nextSibling = node;
		this.childNodes.push(node);
	}

	// All nodes below this one, in document order. Not recursive, so that deep nesting can't overflow the stack
	get descendants() {
		const found = [];
		const pending = this.childNodes.toReversed();
		while (pending.length > 0) {
			const node = pending.pop();
			found.push(node);
			for (let i = node.childNodes.length - 1; i >= 0; i--) pending.push(node.childNodes[i]);
		}
		return found;
	}

	get textContent() {
		return this.descendants.map((node) => (node instanceof Text ? node.data : "")).join("");
	}
}

class Text extends Node {
	constructor(data) {
		super("#text");
		this.data = data;
	}

	get textContent() {
		return this.data;
	}
}

class Element extends Node {
	#attributes = new Map();

	constructor(nodeName, attributes) {
		super(nodeName);
		for (const [, name, doubleQuoted, singleQuoted] of attributes.matchAll(kAttributes)) {
			this.#attributes.set(name, decodeEntities(doubleQuoted ?? singleQuoted));
		}
	}

	getAttribute(name) {
		return this.#attributes.get(name) ?? null;
	}

	getElementsByTagName(tagName) {
		return this.descendants.filter((node) => node instanceof Element && (tagName === "*" || node.nodeName === tagName));
	}
}

class Document extends Node {
	constructor() {
		super("#document");
	}

	get documentElement() {
		return this.childNodes.find((node) => node instanceof Element) ?? null;
	}
}

export class DOMParser {
	parseFromString(xmlString) {
		const doc = new Document();
		const open = [doc]; // the document and the elements that are not closed yet

		for (const [, cdata, endTag, startTag, attributes, text] of xmlString.matchAll(kTokens)) {
			const parent = open.at(-1);
			if (startTag) {
				const element = new Element(startTag, attributes);
				parent.appendChild(element);
				if (!attributes.endsWith("/")) open.push(element);
			} else if (endTag) {
				// also closes the elements inside that have no end tag. Ignored when no such element is open
				const index = open.findLastIndex((node) => node.nodeName === endTag);
				if (index > 0) open.length = index;
			} else if (cdata || text) {
				parent.appendChild(new Text(cdata ?? decodeEntities(text)));
			}
		}
		return doc;
	}
}
