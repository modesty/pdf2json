# Changelog

Notable and breaking changes per version, moved from the readme. See [releases](https://github.com/modesty/pdf2json/releases) for all versions.

## v4.0.0

- **Text encoding removed**: Text in JSON output is no longer URI-encoded (fixes [#385](https://github.com/modesty/pdf2json/issues/385)). Chinese, CJK, and other Unicode characters now display directly as UTF-8 instead of percent-encoded strings. If your application was decoding text with `decodeURIComponent()`, you should remove that step.

- **Text block spacing improvements**: Text block gaps and space widths are now calculated from fontMatrix for more accurate spacing (fixes [#355](https://github.com/modesty/pdf2json/issues/355), [#361](https://github.com/modesty/pdf2json/issues/361), [#319](https://github.com/modesty/pdf2json/issues/319)). This uses actual glyph-based width calculation with proper coordinate system handling and applies textHScale for compressed/expanded text. The spacing in both content.txt and JSON output will be more accurate but may differ from previous versions.

- **Text coordinate fixes**: Text block coordinate calculations have been corrected (fixes [#408](https://github.com/modesty/pdf2json/issues/408)), which may result in slightly different positioning values compared to v3.x.

- **Node.js version requirement**: Minimum Node.js version is now 20.18.0 or higher.

## v3.1.6

- Removed the last runtime dependencies.

## v3.1.0

- Added a build step to output both ES Module and CommonJS bundles.
- `PDFParser` became a named export. The default export was restored in v3.1.1 ([#341](https://github.com/modesty/pdf2json/pull/341)).

## v3.0.0

- Converted CommonJS to ES Modules, plus dependency update and other minor bug fixes. Please update your project configuration file to enable ES Module before upgrade, ex., in `tsconfig.json`, set `"compilerOptions":{"module":"ESNext"}`

## v2.0.0

- Output data fields `Agency` and `Id` are replaced with `Meta`, JSON of the PDF's full metadata. Each page object also added `Width` property besides `Height`.
- Full PDF metadata support
- Simplify root properties, besides the addition of `Meta` as root property, unnecessary "formImage" is removed from v2.0.0, also `Width` is move from root to each page object under `Pages`.
- Improved Stream support with test _`npm run parse-r`_, plus new events are added to PDF.js, including _`readable`_, _`data`_, _`end`_, _`error`_. These new Readable Stream like events can be optional replacement for customed events (_`pdfjs_parseDataReady`_, and _`pdfjs_parseDataError`_). It offers more granular data chunk flow control, like _`readable`_ with Meta, _`data`_ sequence for each PDF page result, instead of _`pdfjs_parseDataReady`_ combines all pages in one shot. See `./lib/parserstream.js` for more details
- Object with {clr:-1} (like HLines, VLines, Fills, etc.) is replaced with {oc: "#xxxxxx"}. If `clr` index value is valid, then `oc` (original color) field is removed.
- Greater performance, near ~20% improvements with PDFs under _test_ directory
- Better exception handling, fixes a few uncaught exception errors
- More test coverage, 4 more test scripts added, see _package.json_ for details
- Easier access to dictionaries, including color, font face and font style
- Refactor to ES6 class for major entry modules
- Dependencies removed: lodash, async and yargs
- Upgrade to Node v14.18.0 LTSs

## v1.1.4

- Unified event data structure: **only when you handle these top level events, no change if you use commandline**

    - event "pdfParser_dataError": {"parserError": errObj}
    - event "pdfParser_dataReady": {"formImage": parseOutput} **note**: "formImage" is removed from v2.0.0.

## v1.0.8

- Fixed [issue 27](https://github.com/modesty/pdf2json/issues/27), it converts x coordinate with the same ratio as y, which is 24 (96/4), rather than 8.7 (96/11), please adjust client renderer accordingly when position all elements' x coordinate.

## v1.0.x

v1.x.x upgraded dependency packages, removed some unnecessary dependencies, started to assumes ES6 / ES2015 with node ~v4.x. More PDFs are added for unit testing.

pdf2json has been in production for over 3 years, it's pretty reliable and solid when parsing hundreds (sometimes tens of thousands) of PDF forms every day, thanks to everybody's help.

Starting v1.0.3, I'm trying to address a long over due annoying problem on [broken text blocks](https://github.com/modesty/pdf2json/issues/18). It's the biggest problem that hinders the efficiency of PDF content creation in our projects. Although the root cause lies in the original PDF streams, since the client doesn't render JSON character by character, it's a problem often appears in final rendered web content. We had to work around it by manually merge those text blocks. With the solution in v1.0.x, the need for manual text block merging is greatly reduced.

The solution is to put to a post-parsing process stage to identify and auto-merge those adjacent blocks. It's not ideal, but works in most of my tests with those 261 PDFs underneath test directory.

The auto merge solution still needs some fine tuning, I keep it as an experimental feature for now, it's off by default, can be turned on by "-m" switch in command line.

In order to support this auto merging capability, text block objects have an additional "sw" (space width of the font) property together with x, y, clr and R. If you have a more effective usage of this new property for merging text blocks, please drop me a line.

## v0.x

- v0.7.0: `TU` (alternative text) for all interactive fields.
- v0.6.8: `-c` flag to extract raw text content.
- v0.6.2: `-t` flag to generate a fields JSON file.
- v0.5.6: `percent` format for text inputs.
- v0.4.4: dashed lines (`dsh`).
- v0.4.3: line colors.
- v0.4.1: more date formats.
- v0.3.9: arbitrary masks for text inputs (`MV`).
- v0.3.7: original color in `oc` when a color is not in the color dictionary.
- v0.3.6: `TU` (alternative text) for text inputs.
- v0.2.2: field attribute mask (`AM`) for read-only and required fields.
- v0.2.1: `pdf2json` command when installed globally.
- v0.1.15: command line utility.
- v0.1.13: text rotation (`RA`).
- v0.1.11: exact text style (`TS`).
- v0.1.8: format detection for text inputs.
- v0.1.5: interactive form elements.
