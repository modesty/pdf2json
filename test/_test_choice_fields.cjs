const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const PDFParser = require("../dist/pdfparser.cjs");

// PDF text string in UTF-16BE with a byte order mark, as OpenOffice writes it
const utf16 = (str) => `<${Buffer.from(`\uFEFF${str}`, "utf16le").swap16().toString("hex")}>`;

const COMBO = 1 << 17;
const MULTI_SELECT = 1 << 21;

// One page with one choice field; extraObjs become objects 5, 6, ...
function buildPdf(field, extraObjs = []) {
	const objs = [
		"<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [4 0 R] >> >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Annots [4 0 R] >>",
		`<< /Type /Annot /Subtype /Widget /FT /Ch /T (choice) /Rect [72 600 200 700] /F 4 ${field} >>`,
		...extraObjs,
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

async function parseChoice(field, extraObjs) {
	const pdfParser = new PDFParser();
	try {
		const data = await new Promise((resolve, reject) => {
			pdfParser.once("pdfParser_dataError", (errData) => {
				const err = errData?.parserError ?? errData;
				reject(err instanceof Error ? err : new Error(String(err)));
			});
			pdfParser.once("pdfParser_dataReady", resolve);
			pdfParser.parseBuffer(buildPdf(field, extraObjs), 0);
		});
		const [{ V, PL }] = data.Pages[0].Fields;
		const [fieldType] = pdfParser.getAllFieldsTypes();
		const [fieldData] = pdfParser.getAllFieldData();
		return { V, PL, fieldType, fieldData };
	} finally {
		pdfParser.destroy();
	}
}

describe("Choice fields", () => {
	it("should return all selected options of a list box", async () => {
		const { V, PL, fieldType, fieldData } = await parseChoice(
			`/Ff ${MULTI_SELECT} /Opt [(Red) (Green) (Blue)] /V [(Red) (Blue)]`
		);
		assert.deepStrictEqual(V, ["Red", "Blue"]);
		for (const field of [fieldType, fieldData]) {
			assert.strictEqual(field.value, "Red");
			assert.deepStrictEqual(field.values, ["Red", "Blue"]);
		}
		assert.deepStrictEqual(PL.V, ["Red", "Green", "Blue"]);
	});

	it("should return a single selected option as a string", async () => {
		const inArray = await parseChoice(`/Ff ${MULTI_SELECT} /Opt [(Red) (Green)] /V [(Green)]`);
		assert.strictEqual(inArray.V, "Green");
		assert.strictEqual(inArray.fieldType.value, "Green");
		assert.ok(!("values" in inArray.fieldType));
		const plain = await parseChoice(`/Ff ${COMBO} /Opt [(Red) (Green)] /V (Green)`);
		assert.strictEqual(plain.V, "Green");
	});

	it("should leave out the value when nothing is selected", async () => {
		const { V, fieldType } = await parseChoice(`/Ff ${MULTI_SELECT} /Opt [(Red) (Green)] /V []`);
		assert.strictEqual(V, undefined);
		assert.strictEqual(fieldType.value, "");
	});

	it("should decode UTF-16 options and values", async () => {
		const opt = `[${utf16("Österreich")} [${utf16("bg")} ${utf16("България")}]]`;
		const { V, PL } = await parseChoice(`/Ff ${COMBO} /Opt ${opt} /V ${utf16("Österreich")}`);
		assert.strictEqual(V, "Österreich");
		assert.deepStrictEqual(PL, { D: ["Österreich", "bg"], V: ["Österreich", "България"] });
	});

	it("should follow references in options and values", async () => {
		const { V, PL } = await parseChoice(`/Ff ${MULTI_SELECT} /Opt [5 0 R [6 0 R (Green)]] /V [5 0 R 6 0 R]`, [
			"(Red)",
			"(G)",
		]);
		assert.deepStrictEqual(V, ["Red", "G"]);
		assert.deepStrictEqual(PL, { D: ["Red", "G"], V: ["Red", "Green"] });
	});

	it("should not fail on references to undefined objects", async () => {
		const items = await parseChoice(`/Ff ${MULTI_SELECT} /Opt [99 0 R (Red) [(G) 99 0 R]] /V [99 0 R (Red)]`);
		assert.strictEqual(items.V, "Red");
		assert.deepStrictEqual(items.PL, { D: ["Red", "G"], V: ["Red", ""] });
		const whole = await parseChoice(`/Ff ${MULTI_SELECT} /Opt 99 0 R /V 99 0 R`);
		assert.strictEqual(whole.V, undefined);
		assert.deepStrictEqual(whole.PL, { D: [], V: [] });
	});
});
