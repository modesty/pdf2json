import { kColors } from "./pdfconst.js";

const dpi = 96.0;
const gridXPerInch = 4.0;
const gridYPerInch = 4.0;

const _pixelXPerGrid = dpi / gridXPerInch;
const _pixelYPerGrid = dpi / gridYPerInch;
const _pixelPerPoint = dpi / 72;

export default class PDFUnit {
	static toFixedFloat(fNum) {
		return parseFloat(fNum.toFixed(3));
	}

	static colorCount() {
		return kColors.length;
	}

	static toPixelX(formX) {
		return Math.round(formX * _pixelXPerGrid);
	}

	static toPixelY(formY) {
		return Math.round(formY * _pixelYPerGrid);
	}

	static pointToPixel(point) {
		// Point unit (1/72 an inch) to pixel units
		return point * _pixelPerPoint;
	}

	static getColorByIndex(clrId) {
		return kColors[clrId];
	}

	static toFormPoint(viewportX, viewportY) {
		return [viewportX / _pixelXPerGrid, viewportY / _pixelYPerGrid];
	}

	static toFormX(viewportX) {
		return PDFUnit.toFixedFloat(viewportX / _pixelXPerGrid);
	}

	static toFormY(viewportY) {
		return PDFUnit.toFixedFloat(viewportY / _pixelYPerGrid);
	}

	// Normalize rectangle rect=[x1, y1, x2, y2] so that (x1,y1) < (x2,y2)
	// For coordinate systems whose origin lies in the bottom-left, this
	// means normalization to (BL,TR) ordering. For systems with origin in the
	// top-left, this means (TL,BR) ordering.
	static normalizeRect(rect) {
		const r = rect.slice(0); // clone rect
		if (rect[0] > rect[2]) {
			r[0] = rect[2];
			r[2] = rect[0];
		}
		if (rect[1] > rect[3]) {
			r[1] = rect[3];
			r[3] = rect[1];
		}
		return r;
	}

	static findColorIndex(color) {
		if (color.length === 4) color += "000";
		//MQZ. 07/29/2013: if color is not in dictionary, just return -1. The caller (pdffont, pdffill) will set the actual color
		return kColors.indexOf(color);
	}

	static dateToIso8601(date) {
		// PDF spec p.160
		if (date.slice(0, 2) === "D:") {
			// D: prefix is optional
			date = date.slice(2);
		}
		let tz = "Z";
		const idx = date.search(/[Z+-]/); // timezone is optional
		if (idx >= 0) {
			// timezone format OHH'mm', where O is Z, + or -, and HH'mm' is optional.
			// Z means UTC even when an offset like 00'00' follows it.
			// Some producers write HH:mm or HHmm, so any one non-digit separator is accepted.
			const m = date.slice(idx).match(/^([+-])(\d{2})\D?(\d{2})?/);
			if (m) tz = `${m[1]}${m[2]}:${m[3] || "00"}`;
			date = date.slice(0, idx);
		}
		const yr = date.slice(0, 4); // everything after year is optional
		const mth = date.slice(4, 6) || "01";
		const day = date.slice(6, 8) || "01";
		const hr = date.slice(8, 10) || "00";
		const min = date.slice(10, 12) || "00";
		const sec = date.slice(12, 14) || "00";
		return `${yr}-${mth}-${day}T${hr}:${min}:${sec}${tz}`;
	}
}
