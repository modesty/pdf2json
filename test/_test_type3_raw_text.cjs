const path = require("node:path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const PDFParser = require("../dist/pdfparser.cjs");

async function parseRawText(file) {
	const pdfParser = new PDFParser(null, true);
	try {
		await new Promise((resolve, reject) => {
			pdfParser.once("pdfParser_dataError", ({ parserError }) => reject(parserError));
			pdfParser.once("pdfParser_dataReady", resolve);
			pdfParser.loadPDF(path.join(__dirname, "pdf/ia", file), 0).catch(reject);
		});
		return pdfParser.getRawTextContent();
	} finally {
		pdfParser.destroy();
	}
}

// These files have Type 3 fonts without a ToUnicode map
describe("Raw text of Type 3 fonts", { timeout: 10000 }, () => {
	for (const file of ["form/ia_scr_1040schb.pdf", "form/ia_scr_4562a.pdf", "inst/ia_ins_4562a.pdf"]) {
		it(`should finish and return the text of ${file}`, async () => {
			assert.match(await parseRawText(file), /Iowa/);
		});
	}
});
