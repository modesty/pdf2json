const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const PDFParser = require("../dist/pdfparser.cjs");

const RADIO = 1 << 15;
const PUSH_BUTTON = 1 << 16;

const VALID_FIELD = "/Subtype /Widget /FT /Tx /T (valid) /V (text)";

// One page with the given annotation, followed by a valid text field
function buildPdf(annotation) {
	const annot = (entries) => `<< /Type /Annot /Rect [72 600 200 620] /F 4 ${entries} >>`;
	const objs = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Annots [4 0 R 5 0 R] >>",
		annot(annotation),
		annot(VALID_FIELD),
		"<< /Type /XObject /Subtype /Form /BBox [0 0 9 9] /Length 0 >>\nstream\n\nendstream",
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

async function parsePage(annotation) {
	const pdfParser = new PDFParser();
	try {
		const data = await new Promise((resolve, reject) => {
			pdfParser.once("pdfParser_dataError", ({ parserError }) => reject(parserError));
			pdfParser.once("pdfParser_dataReady", resolve);
			pdfParser.parseBuffer(buildPdf(annotation), 0);
		});
		return data.Pages[0];
	} finally {
		pdfParser.destroy();
	}
}

const fieldIds = ({ Fields }) => Fields.map(({ id }) => id.Id);

// Without a timeout, a parse that never ends would only fail as "test did not finish"
describe("Malformed annotations", { timeout: 5000 }, () => {
	const appearances = {
		"no appearance": "",
		"an empty appearance": "/AP << >>",
		"an appearance without states": "/AP << /N 6 0 R >>",
		"an appearance that is a number": "/AP 42",
		"an appearance that is a stream": "/AP 6 0 R",
		"a normal appearance that is a number": "/AP << /N 42 >>",
		"a normal appearance that is an array": "/AP << /N [1 2 3] >>",
	};

	for (const [name, ap] of Object.entries(appearances)) {
		it(`should read a check box with ${name}`, async () => {
			const checkBox = `/Subtype /Widget /FT /Btn /T (box) ${ap}`;
			const [on, off, empty] = await Promise.all(["/V /Yes", "/V /Off", ""].map((v) => parsePage(`${checkBox} ${v}`)));

			assert.strictEqual(on.Boxsets[0].boxes[0].id.Id, "box");
			assert.strictEqual(on.Boxsets[0].boxes[0].checked, true);
			assert.strictEqual(off.Boxsets[0].boxes[0].checked, false);
			assert.strictEqual("checked" in empty.Boxsets[0].boxes[0], false);
			assert.deepStrictEqual(fieldIds(on), ["valid"]);
		});

		it(`should read a radio button with ${name}`, async () => {
			const page = await parsePage(`/Subtype /Widget /FT /Btn /Ff ${RADIO} /T (radio) /V /Yes ${ap}`);

			assert.strictEqual(page.Boxsets[0].id.Id, "radio");
			assert.strictEqual(page.Boxsets[0].boxes[0].id.Id, "off");
			assert.deepStrictEqual(fieldIds(page), ["valid"]);
		});
	}

	it("should read a field with an appearance that is not a stream", async () => {
		const text = await parsePage("/Subtype /Widget /FT /Tx /T (text) /AP << /N 42 >>");
		assert.deepStrictEqual(fieldIds(text), ["text", "valid"]);

		for (const state of ["42", "<< >>"]) {
			const box = await parsePage(
				`/Subtype /Widget /FT /Btn /T (box) /V /Yes /AS /Yes /AP << /N << /Yes ${state} >> >>`
			);
			assert.strictEqual(box.Boxsets[0].boxes[0].checked, true);
			assert.deepStrictEqual(fieldIds(box), ["valid"]);
		}
	});

	it("should skip an annotation that can't be read and keep the others", async () => {
		const malformed = [
			`/Subtype /Widget /FT /Btn /Ff ${PUSH_BUTTON} /T (button) /A << /URI (x) >>`,
			"/Subtype /Link /A << /URI (x) >>",
		];
		const pages = await Promise.all(malformed.map(parsePage));
		for (const page of pages) assert.deepStrictEqual(fieldIds(page), ["valid"]);
	});
});
