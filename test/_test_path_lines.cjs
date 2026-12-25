const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const PDFParser = require("../dist/pdfparser.cjs");

// One 600 x 800 page with the given content stream
function buildPdf(content) {
	const objs = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R >>",
		`<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
	];
	let pdf = "%PDF-1.4\n";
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

// Returns the lines as [x, y, length] in PDF points, with y as the top end counted from the page top
async function parseLines(content) {
	const pdfParser = new PDFParser();
	try {
		const data = await new Promise((resolve, reject) => {
			pdfParser.once("pdfParser_dataError", (errData) => reject(new Error(String(errData?.parserError ?? errData))));
			pdfParser.once("pdfParser_dataReady", resolve);
			pdfParser.parseBuffer(buildPdf(content), 0);
		});
		const toPoints = ({ x, y, l }) => [x, y, l].map((v) => v * 16);
		const [{ HLines, VLines }] = data.Pages;
		return { HLines: HLines.map(toPoints), VLines: VLines.map(toPoints) };
	} finally {
		pdfParser.destroy();
	}
}

describe("Lines of stroked paths", () => {
	it("should return all four sides of rectangles that are next to each other in one path", async () => {
		const { HLines, VLines } = await parseLines("100 600 100 50 re 300 600 100 50 re S");
		assert.deepStrictEqual(HLines, [
			[100, 200, 100],
			[100, 150, 100],
			[300, 200, 100],
			[300, 150, 100],
		]);
		assert.deepStrictEqual(VLines, [
			[200, 150, 50],
			[100, 150, 50],
			[400, 150, 50],
			[300, 150, 50],
		]);
	});

	it("should not join rectangles that are below each other in one path", async () => {
		const { VLines } = await parseLines("100 600 100 50 re 100 400 100 50 re S");
		assert.deepStrictEqual(VLines, [
			[200, 150, 50],
			[100, 150, 50],
			[200, 350, 50],
			[100, 350, 50],
		]);
	});

	it("should continue from the start of the subpath after it is closed", async () => {
		const { HLines, VLines } = await parseLines("100 600 m 200 600 l 200 650 l h 100 500 l S");
		assert.deepStrictEqual(HLines, [[100, 200, 100]]);
		assert.deepStrictEqual(VLines, [
			[200, 150, 50],
			[100, 200, 100],
		]);
	});

	it("should close a path that does not begin with a move", async () => {
		const { HLines, VLines } = await parseLines("100 600 l 200 600 l 200 650 l 100 650 l h S");
		assert.deepStrictEqual(HLines, [
			[100, 200, 100],
			[100, 150, 100],
		]);
		assert.deepStrictEqual(VLines, [
			[200, 150, 50],
			[100, 150, 50],
		]);
	});
});
