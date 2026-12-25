const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const PDFParser = require("../dist/pdfparser.cjs");

// One page with the given form fields; the fields and their widgets are objects 4, 5, ...
function buildPdf(objects, fieldRefs, widgetRefs) {
	const objs = [
		`<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [${fieldRefs}] >> >>`,
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Annots [${widgetRefs}] >>`,
		...objects,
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

const widget = (state, i, entries) =>
	`<< /Type /Annot /Subtype /Widget /Rect [${72 + i * 50} 600 ${84 + i * 50} 612] /F 4 /AP << /N << /${state} null /Off null >> >> ${entries} >>`;

// Check boxes with one name, like the filing status of Form 1040: a field with one widget for each state
function buildGroup(value, states, entries = []) {
	const refs = states.map((_, i) => `${i + 5} 0 R`).join(" ");
	const field = `<< /FT /Btn /T (status) ${value} /Kids [${refs}] >>`;
	const widgets = states.map((state, i) => widget(state, i, `/Parent 4 0 R ${entries[i] ?? ""}`));
	return buildPdf([field, ...widgets], "4 0 R", refs);
}

async function parseBoxes(pdf) {
	const pdfParser = new PDFParser();
	try {
		const data = await new Promise((resolve, reject) => {
			pdfParser.once("pdfParser_dataError", (errData) => {
				const err = errData?.parserError ?? errData;
				reject(err instanceof Error ? err : new Error(String(err)));
			});
			pdfParser.once("pdfParser_dataReady", resolve);
			pdfParser.parseBuffer(pdf, 0);
		});
		const checked = data.Pages[0].Boxsets.map(({ boxes }) => boxes[0].checked);
		const values = pdfParser.getAllFieldData().map((field) => field.value);
		return { checked, values };
	} finally {
		pdfParser.destroy();
	}
}

describe("Check boxes with the same name", () => {
	const states = ["Single", "Joint", "Separate"];

	it("should only check the selected box", async () => {
		for (const [i, state] of states.entries()) {
			const appearances = states.map((s) => `/AS /${s === state ? s : "Off"}`);
			const { checked, values } = await parseBoxes(buildGroup(`/V /${state}`, states, appearances));
			const expected = states.map((_, j) => i === j);
			assert.deepStrictEqual(checked, expected);
			assert.deepStrictEqual(values, expected);
		}
	});

	it("should use the field value when the appearance states are missing", async () => {
		const { checked } = await parseBoxes(buildGroup("/V /Joint", states));
		assert.deepStrictEqual(checked, [false, true, false]);
	});

	it("should use the appearance state when a widget has a value of its own", async () => {
		const entries = ["/V /Off /AS /Single", "/V /Off /AS /Off", "/AS /Off"];
		const { checked } = await parseBoxes(buildGroup("/V /Single", states, entries));
		assert.deepStrictEqual(checked, [true, false, false]);
	});

	it("should check all boxes that have the selected state", async () => {
		const { checked } = await parseBoxes(buildGroup("/V /Yes", ["Yes", "No", "Yes"]));
		assert.deepStrictEqual(checked, [true, false, true]);
	});

	it("should compare decoded state names", async () => {
		const { checked } = await parseBoxes(buildGroup("/V /#C3#89t#C3#A9", ["#C3#89t#C3#A9", "Hiver"]));
		assert.deepStrictEqual(checked, [true, false]);
	});

	it("should leave the boxes unchecked when nothing is selected", async () => {
		const off = await parseBoxes(buildGroup("/V /Off", states));
		assert.deepStrictEqual(off.checked, [false, false, false]);
		const blank = await parseBoxes(buildGroup("", states));
		assert.deepStrictEqual(blank.checked, [undefined, undefined, undefined]);
		assert.deepStrictEqual(blank.values, [false, false, false]);
	});

	it("should keep reading single check boxes by their value", async () => {
		const single = (i, value) => widget("Yes", i, `/FT /Btn /T (box${i}) ${value}`);
		const refs = "4 0 R 5 0 R 6 0 R";
		const { checked } = await parseBoxes(
			buildPdf([single(0, "/V /Yes"), single(1, "/V /Off"), single(2, "")], refs, refs)
		);
		assert.deepStrictEqual(checked, [true, false, undefined]);
	});
});
