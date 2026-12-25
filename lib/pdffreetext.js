import { Buffer } from "node:buffer";
import { PJS } from "./pdfjs-logger.js";
import PDFUnit from "./pdfunit.js";

//PDF Spec p.624 TABLE 8.25: the Q entry is an index into this list
const kAlignments = ["left", "center", "right"];

//PDF Spec p.623: a FreeText annotation shows its text on the page. It is not a form field
export default class PDFFreeText {
	static isFreeText(annotation) {
		return annotation.subtype === "FreeText";
	}

	// The engine keeps no text for FreeText annotations: add it to the data of each one that the engine reads
	static addTextToAnnotations(PDFJS) {
		const { Annotation, stringToPDFString } = PDFJS;
		const { fromRef } = Annotation;

		Annotation.fromRef = function (xref, ref) {
			const annotation = fromRef.call(this, xref, ref);
			if (annotation && PDFFreeText.isFreeText(annotation.data)) {
				Object.assign(annotation.data, PDFFreeText.#readText(xref.fetchIfRef(ref), stringToPDFString));
			}
			return annotation;
		};
	}

	static #readText(dict, decodeText) {
		// an entry of another type is invalid. Decoding it would throw and stop the whole parse
		const decode = (value) => (typeof value === "string" ? decodeText(value) : "");

		//PDF Spec p.617: a carriage return separates paragraphs
		const text = decode(dict.get("Contents")).replace(/\r\n?/g, "\n");
		const textAlignment = dict.get("Q");

		//PDF Spec p.683: the text of RC, an XML string, should be in Contents too
		if (!text.trim() && PDFFreeText.#hasRichText(dict, decode)) {
			PJS.warn("FreeText annotation skipped: it has rich text (RC) but no plain text (Contents)");
		}
		return { text, textAlignment };
	}

	//PDF Spec p.624 TABLE 8.25: RC is a text string or a text stream
	static #hasRichText(dict, decode) {
		try {
			const richText = dict.get("RC");
			const isStream = typeof richText?.getBytes === "function";
			const xml = decode(isStream ? Buffer.from(richText.getBytes()).toString("latin1") : richText);
			return />[^<>]*[^<>\s]/.test(xml);
		} catch {
			// a corrupt stream must not stop the parse. It may have held text, so it counts as rich text
			return true;
		}
	}

	// Returns the output object, or null when the annotation has no text
	static toOutput({ rect, text, textAlignment }, viewport) {
		if (!text.trim()) return null;

		const [left, top, right, bottom] = PDFUnit.normalizeRect(viewport.convertToViewportRectangle(rect));
		return {
			type: "FreeText",
			x: PDFUnit.toFormX(left),
			y: PDFUnit.toFormY(top),
			w: PDFUnit.toFormX(right - left),
			h: PDFUnit.toFormY(bottom - top),
			A: (typeof textAlignment === "number" && kAlignments[textAlignment]) || "left",
			V: text,
		};
	}
}
