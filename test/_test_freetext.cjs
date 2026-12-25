const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { deflateSync } = require("node:zlib");
const PDFParser = require("../dist/pdfparser.cjs");

// PDF text string in UTF-16BE with a byte order mark
const utf16 = (str) => `<${Buffer.from(`\uFEFF${str}`, "utf16le").swap16().toString("hex")}>`;

const stream = (dict, content) => `<< ${dict} /Length ${content.length} >>\nstream\n${content}\nendstream`;

const HIDDEN = 1 << 1;
const NO_VIEW = 1 << 5;
const TEXT_FIELD = "/Subtype /Widget /FT /Tx /T (name) /V (Ann) /Rect [72 600 200 620]";

const freeText = (entries) => `/Subtype /FreeText /DA (/Helv 12 Tf 0 g) /Rect [100 500 300 540] ${entries}`;

// One page with the text "Body" and the given annotations. Object 5 is an appearance stream that draws "Note".
// The extra objects are numbered after the annotations, which start at 7
function buildPdf(annots, rotate = 0, extraObjs = []) {
	const refs = annots.map((_, i) => `${i + 7} 0 R`).join(" ");
	const objs = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Rotate ${rotate} /Contents 4 0 R /Resources << /Font << /Helv 6 0 R >> >> /Annots [${refs}] >>`,
		stream("", "BT /Helv 12 Tf 72 700 Td (Body) Tj ET"),
		stream(
			"/Type /XObject /Subtype /Form /BBox [0 0 200 40] /Resources << /Font << /Helv 6 0 R >> >>",
			"BT /Helv 12 Tf 2 20 Td (Note) Tj ET"
		),
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
		...annots.map((annot) => `<< /Type /Annot ${annot} >>`),
		...extraObjs,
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

async function parse(annots, rotate) {
	const pdfParser = new PDFParser(null, true);
	try {
		const data = await new Promise((resolve, reject) => {
			pdfParser.once("pdfParser_dataError", (errData) => {
				const err = errData?.parserError ?? errData;
				reject(err instanceof Error ? err : new Error(String(err)));
			});
			pdfParser.once("pdfParser_dataReady", resolve);
			pdfParser.parseBuffer(buildPdf(annots, rotate), 0);
		});
		return {
			page: data.Pages[0],
			fieldTypes: pdfParser.getAllFieldsTypes(),
			fieldData: pdfParser.getAllFieldData(),
			rawText: pdfParser.getRawTextContent(),
			mergedPage: pdfParser.getMergedTextBlocksIfNeeded().Pages[0],
		};
	} finally {
		pdfParser.destroy();
	}
}

// The engine binds console.log when it loads, so its warnings are observed from a separate process
function warningsOf(annots, extraObjs) {
	const script = `
		const PDFParser = require(${JSON.stringify(require.resolve("../dist/pdfparser.cjs"))});
		const parser = new PDFParser();
		parser.once("pdfParser_dataError", (err) => { console.error(err); process.exitCode = 1; });
		parser.parseBuffer(Buffer.from(process.argv[1], "base64"));
	`;
	const args = ["-e", script, buildPdf(annots, 0, extraObjs).toString("base64")];
	const stdout = execFileSync(process.execPath, args, { encoding: "utf8" });
	return stdout.split("\n").filter((line) => line.startsWith("Warning:") && !line.includes("fake worker"));
}

describe("FreeText annotations", () => {
	it("should return text, position and alignment, with or without an appearance stream", async () => {
		const expected = { type: "FreeText", x: 6.25, y: 15.75, w: 12.5, h: 2.5, A: "left", V: "Note" };
		for (const appearance of ["", "/AP << /N 5 0 R >>"]) {
			const { page, mergedPage } = await parse([freeText(`/Contents (Note) ${appearance}`)]);
			assert.deepStrictEqual(page.Annots, [expected]);
			assert.deepStrictEqual(mergedPage.Annots, [expected]);
		}
	});

	it("should map Q to the alignment and fall back to left", async () => {
		const { page } = await parse(["/Q 0", "/Q 1", "/Q 2", "/Q 9"].map((q) => freeText(`/Contents (Note) ${q}`)));
		assert.deepStrictEqual(
			page.Annots.map(({ A }) => A),
			["left", "center", "right", "left"]
		);
	});

	it("should fall back to left when Q is not a number", async () => {
		const invalid = ["/Q (length)", "/Q (toString)", "/Q (1)", "/Q [1]"];
		const { page } = await parse(invalid.map((q) => freeText(`/Contents (Note) ${q}`)));
		assert.deepStrictEqual(
			page.Annots.map(({ A }) => A),
			invalid.map(() => "left")
		);
	});

	it("should position the annotation on a rotated page", async () => {
		const { page } = await parse([freeText("/Contents (Note)")], 90);
		const [{ x, y, w, h }] = page.Annots;
		assert.deepStrictEqual({ x, y, w, h }, { x: 31.25, y: 6.25, w: 2.5, h: 12.5 });
	});

	it("should decode UTF-16 text and use \\n for every line ending", async () => {
		const { page } = await parse([freeText(`/Contents ${utf16("你好\ré\r\nb\nc")}`)]);
		assert.strictEqual(page.Annots[0].V, "你好\né\nb\nc");
	});

	it("should leave out empty and hidden annotations", async () => {
		const { page } = await parse([
			freeText(""),
			freeText("/Contents ()"),
			freeText("/Contents ( \\r )"),
			freeText(`/Contents (Note) /F ${HIDDEN}`),
			freeText(`/Contents (Note) /F ${NO_VIEW}`),
		]);
		assert.ok(!("Annots" in page));
	});

	it("should ignore Contents that is not a string", async () => {
		const { page } = await parse([
			freeText("/Contents /Name"),
			freeText("/Contents 5 0 R"),
			freeText("/Contents 42"),
			freeText("/Contents (Note)"),
		]);
		assert.deepStrictEqual(
			page.Annots.map(({ V }) => V),
			["Note"]
		);
	});

	it("should not change form fields, their tab indexes or the page text", async () => {
		const withoutNote = await parse([TEXT_FIELD]);
		const withNote = await parse([freeText("/Contents (Note) /T (Author) /AP << /N 5 0 R >>"), TEXT_FIELD]);

		assert.strictEqual(withNote.page.Annots.length, 1);
		assert.strictEqual(withNote.page.Fields[0].TI, 0);
		delete withNote.page.Annots;
		assert.deepStrictEqual(withNote, withoutNote);
	});

	it("should not warn about FreeText that has text or is empty", () => {
		const emptyRichText = freeText("/RC (<body><p> </p></body>)");
		const annots = [freeText("/Contents (Note) /RC (<body><p>Note</p></body>)"), freeText(""), emptyRichText];
		assert.deepStrictEqual(warningsOf(annots), []);
	});

	it("should warn when the text is only in RC", async () => {
		const annots = [freeText('/RC (<?xml version="1.0"?><body><p>Rich</p></body>)')];
		assert.ok(!("Annots" in (await parse(annots)).page));

		const warnings = warningsOf(annots);
		assert.strictEqual(warnings.length, 1);
		assert.match(warnings[0], /FreeText annotation skipped: .* no plain text \(Contents\)/);
	});

	it("should warn when RC is a stream with text, or one that cannot be read", () => {
		const xml = "<body><p>Rich</p></body>";
		const deflated = deflateSync(xml).toString("latin1");
		const streams = [
			stream("", xml),
			stream("/Filter /FlateDecode", deflated),
			stream("/Filter /FlateDecode", "corrupt"),
			stream("/Filter /FlateDecode", `${deflated.slice(0, 2)}\xFF\xFF\xFF\xFF`),
		];
		for (const rc of streams) {
			// the engine may add a warning of its own about a corrupt stream
			const skipped = warningsOf([freeText("/RC 8 0 R")], [rc]).filter((line) => line.includes("FreeText annotation"));
			assert.strictEqual(skipped.length, 1, rc);
		}
	});

	it("should not warn when RC is a stream without text", () => {
		assert.deepStrictEqual(warningsOf([freeText("/RC 8 0 R")], [stream("", "<body><p> </p></body>")]), []);
	});

	it("should keep the engine's own warning about hidden annotations", () => {
		const warnings = warningsOf([freeText(`/Contents (Note) /F ${HIDDEN}`)]);
		assert.strictEqual(warnings.length, 1);
		assert.match(warnings[0], /notViewable annotation type: FreeText/);
	});
});
