const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const PDFParser = require("../dist/pdfparser.cjs");

// One empty page and the given XMP metadata
function buildPdf(xmp) {
	const content = Buffer.from(xmp, "utf8").toString("latin1");
	const objs = [
		"<< /Type /Catalog /Pages 2 0 R /Metadata 4 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>",
		`<< /Type /Metadata /Subtype /XML /Length ${content.length} >>\nstream\n${content}\nendstream`,
	];
	let pdf = "%PDF-1.7\n";
	const offsets = objs.map((obj, i) => {
		const offset = pdf.length;
		pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
		return offset;
	});
	const xref = pdf.length;
	pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
	pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
	pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
	return Buffer.from(pdf, "latin1");
}

async function metadataOf(pdf) {
	const pdfParser = new PDFParser();
	try {
		const { Meta } = await new Promise((resolve, reject) => {
			pdfParser.once("pdfParser_dataError", ({ parserError }) => reject(parserError));
			pdfParser.once("pdfParser_dataReady", resolve);
			pdfParser.parseBuffer(pdf, 0);
		});
		return Meta.Metadata;
	} finally {
		pdfParser.destroy();
	}
}

const xmpMeta = (descriptions) =>
	`<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/">\n<rdf:RDF>\n${descriptions}\n</rdf:RDF>\n</x:xmpmeta>\n<?xpacket end="w"?>`;
const description = (content) => `<rdf:Description rdf:about="">\n${content}\n</rdf:Description>`;

const parseXmp = (descriptions) => metadataOf(buildPdf(xmpMeta(descriptions)));

describe("XMP metadata", () => {
	it("should read the metadata of a real PDF", async () => {
		const metadata = await metadataOf(fs.readFileSync(path.join(__dirname, "pdf/fd/form/F1040.pdf")));
		assert.strictEqual(metadata["dc:format"], "application/pdf");
		assert.strictEqual(metadata["dc:creator"], "SE:W:CAR:MP");
		assert.strictEqual(metadata["dc:description"], "U.S. Individual Income Tax Return");
		assert.strictEqual(metadata["xmp:creatortool"], "Adobe Acrobat Pro 10.1.8");
	});

	it("should read every description, nested text, entities, CDATA and Unicode", async () => {
		const metadata = await parseXmp(
			[
				description(
					"<dc:title><rdf:Alt><rdf:li xml:lang='x-default'>A &amp; B &#x4F60;&#22909; é</rdf:li></rdf:Alt></dc:title>"
				),
				'<rdf:Description rdf:about="a > b"/>',
				description(
					"<!-- <pdf:Skipped>no</pdf:Skipped> --><pdf:Empty/><pdf:Producer><![CDATA[<P&amp;>]]></pdf:Producer>"
				),
			].join("\n")
		);
		assert.deepStrictEqual(metadata, { "dc:title": "A & B 你好 é", "pdf:empty": "", "pdf:producer": "<P&amp;>" });
	});

	it("should parse the PDF when the metadata is invalid", async () => {
		const valid = "<pdf:Producer>P</pdf:Producer>";
		assert.deepStrictEqual(await parseXmp(description(`${valid}</b><a>&#x110000;`)), {
			"pdf:producer": "P",
			a: "&#x110000;",
		});
		assert.deepStrictEqual(await metadataOf(buildPdf("<?xpacket")), {});
		assert.deepStrictEqual(await metadataOf(buildPdf("<x:xmpmeta/>")), {});
		assert.deepStrictEqual(await metadataOf(buildPdf("not XML")), {});
		const depth = 50000;
		const nested = `<dc:title>${"<b>".repeat(depth)}deep${"</b>".repeat(depth)}</dc:title>`;
		assert.deepStrictEqual(await parseXmp(description(nested)), { "dc:title": "deep" });
	});
});
