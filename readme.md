# pdf2json: PDF to JSON parser

[![npm version](https://img.shields.io/npm/v/pdf2json)](https://www.npmjs.com/package/pdf2json)
[![npm downloads](https://img.shields.io/npm/dw/pdf2json)](https://www.npmjs.com/package/pdf2json)
[![GitHub stars](https://img.shields.io/github/stars/modesty/pdf2json)](https://github.com/modesty/pdf2json/stargazers)
![GitHub forks](https://img.shields.io/github/forks/modesty/pdf2json?style=social)
![GitHub watchers](https://img.shields.io/github/watchers/modesty/pdf2json?style=social)
![GitHub repo size](https://img.shields.io/github/repo-size/modesty/pdf2json)
![GitHub last commit](https://img.shields.io/github/last-commit/modesty/pdf2json?color=red)
[![License](https://img.shields.io/npm/l/pdf2json)](https://github.com/modesty/pdf2json/blob/master/license.txt)

pdf2json converts PDF files to JSON and text in Node.js. It extracts text, form fields and page layout, as a module or from the command line. It is built on a fork of [PDF.js](https://github.com/mozilla/pdf.js/) and has no runtime dependencies.

## Features

- **Text**: text blocks with position, font, color and rotation, or the raw text of the whole document.
- **Form fields**: text inputs, check boxes, radio buttons, drop-down lists, link buttons and signatures, with their values.
- **Layout**: page size, lines and filled areas.
- **Annotations and metadata**: FreeText annotations and the document's metadata.
- **Module and command line**: ES Module and CommonJS bundles with TypeScript types, a stream API, and a CLI for files or directories.
- **No runtime dependencies** since v3.1.6.

## Quick start

```terminal
npm install pdf2json
```

```javascript
import PDFParser from "pdf2json";

const pdfParser = new PDFParser();

pdfParser.on("pdfParser_dataError", (errData) => console.error(errData.parserError));
pdfParser.on("pdfParser_dataReady", (pdfData) => {
 console.dir(pdfData.Pages[0].Texts[1], { depth: null });
 console.log(pdfParser.getAllFieldData().filter((field) => field.value));
});

await pdfParser.loadPDF("./form.pdf");
```

Or from the command line, without writing code:

```terminal
npx pdf2json -f ./form.pdf -o ./output -t -c
```

## Install

Requires Node.js 22.23.2 or later. It also runs on Deno and Bun.

```terminal
npm install pdf2json
```

To use the `pdf2json` command anywhere, install it globally:

```terminal
npm install -g pdf2json
```

See the [changelog](https://github.com/modesty/pdf2json/blob/master/CHANGELOG.md) for breaking changes before you upgrade from an older major version.

## Code examples

`PDFParser` is the default export. In CommonJS, use `const PDFParser = require("pdf2json");`.

### Write the parsed PDF to a JSON file

```javascript
import { writeFile } from "node:fs/promises";
import PDFParser from "pdf2json";

const pdfParser = new PDFParser();

pdfParser.on("pdfParser_dataError", (errData) => console.error(errData.parserError));
pdfParser.on("pdfParser_dataReady", async (pdfData) => {
 await writeFile("./form.json", JSON.stringify(pdfData));
 console.log("Done.");
});

await pdfParser.loadPDF("./form.pdf");
```

### Extract text

Pass `true` as the second constructor argument, otherwise `getRawTextContent()` returns an empty string:

```javascript
import { writeFile } from "node:fs/promises";
import PDFParser from "pdf2json";

const pdfParser = new PDFParser(null, true);

pdfParser.on("pdfParser_dataError", (errData) => console.error(errData.parserError));
pdfParser.on("pdfParser_dataReady", async () => {
 await writeFile("./form.content.txt", pdfParser.getRawTextContent());
 console.log("Done.");
});

await pdfParser.loadPDF("./form.pdf");
```

### Extract form fields

```javascript
import { writeFile } from "node:fs/promises";
import PDFParser from "pdf2json";

const pdfParser = new PDFParser();

pdfParser.on("pdfParser_dataError", (errData) => console.error(errData.parserError));
pdfParser.on("pdfParser_dataReady", async () => {
 await writeFile("./form.fields.json", JSON.stringify(pdfParser.getAllFieldData()));
 console.log("Done.");
});

await pdfParser.loadPDF("./form.pdf");
```

### Parse a buffer

```javascript
import { readFile } from "node:fs/promises";
import PDFParser from "pdf2json";

const pdfParser = new PDFParser();

pdfParser.on("pdfParser_dataError", (errData) => console.error(errData.parserError));
pdfParser.on("pdfParser_dataReady", (pdfData) => console.log(`${pdfData.Pages.length} pages`));

pdfParser.parseBuffer(await readFile("./form.pdf"));
```

### Handle one page at a time

```javascript
import PDFParser from "pdf2json";

const pdfParser = new PDFParser();

pdfParser.on("pdfParser_dataError", (errData) => console.error(errData.parserError));
pdfParser.on("readable", ({ Meta }) => console.log("PDF metadata", Meta));
pdfParser.on("data", (page) => console.log(page ? `Page with ${page.Texts.length} text blocks` : "All pages parsed"));

await pdfParser.loadPDF("./form.pdf");
```

### Use streams

`StringifyStream` and `ParserStream` are static properties of `PDFParser`:

```javascript
import { createReadStream, createWriteStream } from "node:fs";
import PDFParser from "pdf2json";

const { ParserStream, StringifyStream } = PDFParser;
const pdfParser = new PDFParser(null, true);

pdfParser.on("pdfParser_dataError", (errData) => console.error(errData.parserError));

const outputStream = createWriteStream("./form.json");
outputStream.on("finish", () => {
 // The PDF is parsed: the other outputs are now available as streams too
 const textStream = ParserStream.createOutputStream("./form.content.txt", console.log, console.error);
 pdfParser.getRawTextContentStream().pipe(textStream);

 const fieldsStream = ParserStream.createOutputStream("./form.fields.json", console.log, console.error);
 pdfParser.getAllFieldsTypesStream().pipe(new StringifyStream()).pipe(fieldsStream);

 const mergedStream = ParserStream.createOutputStream("./form.merged.json", console.log, console.error);
 pdfParser.getMergedTextBlocksStream().pipe(new StringifyStream()).pipe(mergedStream);
});

createReadStream("./form.pdf")
 .pipe(pdfParser.createParserStream())
 .pipe(new StringifyStream())
 .pipe(outputStream);
```

If parsing fails, `pdfParser_dataError` is raised and the output stream does not finish. See [p2jcli.ts](https://github.com/modesty/pdf2json/blob/master/src/cli/p2jcli.ts) for how the CLI uses these streams.

## Command line

```terminal
pdf2json -f <file_or_directory> [-o <output_directory>] [options]
```

A PDF file is converted to a JSON file with the same name. For a directory, every `.pdf` file directly in it is converted, except hidden files (dotfiles).

### Flags

| Flag | Long | Description |
|------|------|-------------|
| `-f` | `--file` | (required) Path to a PDF file or a directory of PDF files to parse |
| `-o` | `--output` | Output directory (created automatically if it doesn't exist; defaults to input directory) |
| `-s` | `--silent` | Suppress the PDF engine's warnings and info logs; status messages are still printed |
| `-t` | `--fieldTypes` | Generate a `.fields.json` file with form field ids and types |
| `-c` | `--content` | Generate a `.content.txt` file with extracted text content |
| `-m` | `--merge` | Generate a `.merged.json` file with auto-merged broken text blocks |
| `-r` | `--stream` | Use stream-based parsing instead of loading the entire file into memory |
| `-si` | `--singleton` | Reuse a single PDFParser instance across all files in a directory (reduces memory for batch processing) |
| `-j` | `--json` | Output a structured JSON summary to stdout (version, file paths, stats, errors) instead of status messages |
| `-q` | `--quiet` | Suppress all non-error output, including status messages |
| `-v` | `--version` | Print the version number and exit |
| `-h` | `--help` | Print help message and exit |

### Exit codes

| Code | Meaning |
|------|---------|
| `0`  | All files parsed successfully |
| `1`  | One or more files failed to parse |
| `2`  | Invalid arguments or usage error (e.g. missing `-f`) |
| `3`  | I/O error (file not found, permission denied) |

### `--json` output

```json
{
  "version": "4.1.2",
  "input": "/path/to/input.pdf",
  "outputs": [
    { "type": "json", "path": "/path/to/output.json" },
    { "type": "fields", "path": "/path/to/output.fields.json" },
    { "type": "content", "path": "/path/to/output.content.txt" },
    { "type": "merged", "path": "/path/to/output.merged.json" }
  ],
  "stats": { "input": 1, "success": 1, "failed": 0 },
  "errors": [],
  "elapsedMs": 234
}
```

The summary is printed on one line. The PDF engine may print other lines before it, such as parsing errors, or `Warning: Setting up fake worker.` with `-r`: pipe through `grep '^{'` to keep the JSON line.

### Fields output

The `.fields.json` file from `-t` holds the result of `getAllFieldsTypes()`, an array with one object per field:

- `id`: field ID
- `type`: field type, such as `alpha`, `box`, `radio`, `date` or `signature`
- `calc`: `true` if the field is read-only
- `value`: value of the field; the first selected option when a list box has several
- `values`: all selected options, only present when a list box has more than one

```json
[
 { "id": "ADDRCH", "type": "alpha", "calc": false, "value": "user input data" },
 { "id": "FSRB", "type": "radio", "calc": false, "value": "Single" },
 { "id": "FSRB", "type": "radio", "calc": false, "value": "Married" },
 { "id": "APPROVED", "type": "alpha", "calc": true, "value": "Approved Form" }
]
```

It describes the form, not its state: every option of a radio button group is listed, and `value` is empty for a check box. For the selected radio button and `true` or `false` for a check box, call `getAllFieldData()` from code.

### Logging

The PDF engine has three log levels: 0 (errors), 1 (warnings) and 5 (infos). The CLI uses 5 by default, and 0 with `-s`, `-q` or `-j`. The module uses 1 by default; set it with the second argument of `loadPDF` or `parseBuffer`:

```javascript
pdfParser.loadPDF("./form.pdf", 0);
```

To turn off the engine's logs completely, set the environment variable `PDF2JSON_DISABLE_LOGS` to `1`.

## API reference

### `new PDFParser(context, needRawText, password)`

All arguments are optional:

- `context`: an object whose `destroy()` method is called when the parser is destroyed, or `null`
- `needRawText`: `true` to collect the text for `getRawTextContent()`
- `password`: password of an encrypted PDF

### Events

| Event | Argument | Raised when |
|-------|----------|-------------|
| `pdfParser_dataReady` | the [parsed output](#output-format) | the whole document is parsed |
| `pdfParser_dataError` | `{ parserError }` | parsing fails |
| `readable` | `{ Transcoder, Meta }` | metadata is parsed, before the first page |
| `data` | a [page](#page-object), or `null` after the last one | a page is parsed |

### Methods

- `loadPDF(pdfFilePath, verbosity)`: parses a file. Returns a promise that is rejected when the file can't be read; parsing errors are raised as `pdfParser_dataError` instead.
- `parseBuffer(pdfBuffer, verbosity)`: parses PDF bytes in memory. `pdfBuffer` can be any `ArrayBufferView`: a `Buffer`, `Uint8Array`, other typed array or `DataView`. Only the viewed bytes are read, and they are not modified. Throws an `Error` when the buffer is empty or not an `ArrayBufferView`; wrap an `ArrayBuffer` with `new Uint8Array(arrayBuffer)`.
- `createParserStream()`: returns a transform stream that takes PDF bytes and outputs the parsed object.
- `getRawTextContent()`: returns all text as a string. Requires `needRawText`.
- `getAllFieldData()`: returns an array of fields with their current values. For a radio button group, only the selected button is included.
- `getAllFieldsTypes()`: returns an array of fields as described in [Fields output](#fields-output).
- `getMergedTextBlocksIfNeeded()`: returns the parsed output with broken text blocks merged.
- `getRawTextContentStream()`, `getAllFieldsTypesStream()`, `getMergedTextBlocksStream()`: return the same results as readable streams.
- `destroy()`: removes all listeners and releases the parsed data.

Call the `get…` methods after `pdfParser_dataReady`.

## Output format

The parsed output has three properties:

- `Transcoder`: pdf2json name and version
- `Meta`: the metadata of the PDF document
- `Pages`: an array of [page objects](#page-object)

`Meta` for `./test/pdf/fd/form/F1040.pdf`:

```javascript
Meta: {
 PDFFormatVersion: '1.7',
 IsAcroFormPresent: true,
 IsXFAPresent: false,
 Author: 'SE:W:CAR:MP',
 Subject: 'U.S. Individual Income Tax Return',
 Creator: 'Adobe Acrobat Pro 10.1.8',
 Producer: 'Adobe Acrobat Pro 10.1.8',
 CreationDate: "D:20131203133943-08'00'",
 ModDate: "D:20140131180702-08'00'",
 Metadata: {
  'xmp:modifydate': '2014-01-31T18:07:02-08:00',
  'xmp:createdate': '2013-12-03T13:39:43-08:00',
  'xmp:metadatadate': '2014-01-31T18:07:02-08:00',
  'xmp:creatortool': 'Adobe Acrobat Pro 10.1.8',
  'dc:format': 'application/pdf',
  'dc:description': 'U.S. Individual Income Tax Return',
  'dc:creator': 'SE:W:CAR:MP',
  'xmpmm:documentid': 'uuid:4d81e082-7ef2-4df7-b07b-8190e5d3eadf',
  'xmpmm:instanceid': 'uuid:7ea96d1c-3d2f-284a-a469-f0f284a093de',
  'pdf:producer': 'Adobe Acrobat Pro 10.1.8',
  'adhocwf:state': '1',
  'adhocwf:version': '1.1'
 }
}
```

### Page object

Positions and sizes are in page units, from the top left corner of the page. One page unit is 16 points (1/72 inch), so a US Letter page is 38.25 wide and 49.5 high.

- 'Height': height of the page in page unit
- 'Width': width of the page in page unit
- 'HLines': horizontal line array, each line has 'x', 'y' in relative coordinates for positioning, and 'w' for width, plus 'l' for length. Both width and length are in page unit
- 'VLines': vertical line array, each line has 'x', 'y' in relative coordinates for positioning, and 'w' for width, plus 'l' for length. Both width and length are in page unit;
    - The color of horizontal and vertical lines is set in 'clr' if found in the color dictionary, or in 'oc' if not
    - 'dsh' is 1 for a dashed line, and not present for a solid line
- 'Fills': an array of rectangular area with solid color fills, same as lines, each 'fill' object has 'x', 'y' in relative coordinates for positioning, 'w' and 'h' for width and height in page unit, plus 'clr' to reference a color with index in the [color dictionary](#dictionaries), or 'oc' with the original color if it is not in the dictionary
- 'Texts': an array of text blocks with position, actual text and styling information:
    - 'x' and 'y': relative coordinates for positioning
    - 'clr': a color index in color dictionary, same as in 'Fills'. If the color isn't in the dictionary, 'oc' holds the original color instead
    - 'A': text alignment, including:
        - left
        - center
        - right
    - 'R': an array of text runs, each with these fields:
        - 'T': actual text
        - 'S': style index from style dictionary. See [Dictionaries](#dictionaries)
        - 'TS': [fontFaceId, fontSize, 1/0 for bold, 1/0 for italic]
- 'Fields' and 'Boxsets': form elements, see [Form elements](#form-elements)
- 'Annots': an array of annotations that are not form elements, only present when the page has some. Currently it holds FreeText annotations (text notes or typewriter text added on top of the page); empty and hidden ones are left out. Their text is not part of 'Texts', 'Fields' or the raw text content:
    - 'type': 'FreeText'. Check it before reading other properties, because more annotation types may be added
    - 'x', 'y', 'w' and 'h': relative coordinates and size in page unit
    - 'A': text alignment: left, center or right
    - 'V': the text, "\n" separates lines

```javascript
Annots: [
 {
  type: "FreeText",
  x: 6.25,
  y: 15.75,
  w: 12.5,
  h: 2.5,
  A: "left",
  V: "First line\nSecond line"
 }
]
```

### Dictionaries

To keep the output small, common colors and text styles are written as an index in a dictionary. Get the dictionaries from the static properties of `PDFParser`:

```javascript
console.dir(PDFParser.colorDict);
console.dir(PDFParser.fontFaceDict);
console.dir(PDFParser.fontStyleDict);
```

Color dictionary:

```javascript
const kColors = [
 "#000000", // 0
 "#ffffff", // 1
 "#4c4c4c", // 2
 "#808080", // 3
 "#999999", // 4
 "#c0c0c0", // 5
 "#cccccc", // 6
 "#e5e5e5", // 7
 "#f2f2f2", // 8
 "#008000", // 9
 "#00ff00", // 10
 "#bfffa0", // 11
 "#ffd629", // 12
 "#ff99cc", // 13
 "#004080", // 14
 "#9fc0e1", // 15
 "#5580ff", // 16
 "#a9c9fa", // 17
 "#ff0080", // 18
 "#800080", // 19
 "#ffbfff", // 20
 "#e45b21", // 21
 "#ffbfaa", // 22
 "#008080", // 23
 "#ff0000", // 24
 "#fdc59f", // 25
 "#808000", // 26
 "#bfbf00", // 27
 "#824100", // 28
 "#007256", // 29
 "#008000", // 30
 "#000080", // Last + 1
 "#008080", // Last + 2
 "#800080", // Last + 3
 "#ff0000", // Last + 4
 "#0000ff", // Last + 5
 "#008000", // Last + 6
];
```

Style dictionary:

```javascript
const kFontFaces = [
 "quicktype,arial,helvetica,sans-serif", // 00 - QuickType - sans-serif variable font
 "quicktype condensed,arial narrow,arial,helvetica,sans-serif", // 01 - QuickType Condensed - thin sans-serif variable font
 "quicktypepi,quicktypeiipi", // 02 - QuickType Pi
 "quicktype mono,courier new,courier,monospace", // 03 - QuickType Mono - san-serif fixed font
 "ocr-a,courier new,courier,monospace", // 04 - OCR-A - OCR readable san-serif fixed font
 "ocr b mt,courier new,courier,monospace", // 05 - OCR-B MT - OCR readable san-serif fixed font
];

const kFontStyles = [
 // Face  Size Bold Italic  StyleID(Comment)
 // ----- ---- ---- -----  -----------------
 [0, 6, 0, 0], //00
 [0, 8, 0, 0], //01
 [0, 10, 0, 0], //02
 [0, 12, 0, 0], //03
 [0, 14, 0, 0], //04
 [0, 18, 0, 0], //05
 [0, 6, 1, 0], //06
 [0, 8, 1, 0], //07
 [0, 10, 1, 0], //08
 [0, 12, 1, 0], //09
 [0, 14, 1, 0], //10
 [0, 18, 1, 0], //11
 [0, 6, 0, 1], //12
 [0, 8, 0, 1], //13
 [0, 10, 0, 1], //14
 [0, 12, 0, 1], //15
 [0, 14, 0, 1], //16
 [0, 18, 0, 1], //17
 [0, 6, 1, 1], //18
 [0, 8, 1, 1], //19
 [0, 10, 1, 1], //20
 [0, 12, 1, 1], //21
 [0, 14, 1, 1], //22
 [0, 18, 1, 1], //23
 [1, 6, 0, 0], //24
 [1, 8, 0, 0], //25
 [1, 10, 0, 0], //26
 [1, 12, 0, 0], //27
 [1, 14, 0, 0], //28
 [1, 18, 0, 0], //29
 [1, 6, 1, 0], //30
 [1, 8, 1, 0], //31
 [1, 10, 1, 0], //32
 [1, 12, 1, 0], //33
 [1, 14, 1, 0], //34
 [1, 18, 1, 0], //35
 [1, 6, 0, 1], //36
 [1, 8, 0, 1], //37
 [1, 10, 0, 1], //38
 [1, 12, 0, 1], //39
 [1, 14, 0, 1], //40
 [1, 18, 0, 1], //41
 [2, 8, 0, 0], //42
 [2, 10, 0, 0], //43
 [2, 12, 0, 0], //44
 [2, 14, 0, 0], //45
 [2, 18, 0, 0], //46
 [3, 8, 0, 0], //47
 [3, 10, 0, 0], //48
 [3, 12, 0, 0], //49
 [4, 12, 0, 0], //50
 [0, 9, 0, 0], //51
 [0, 9, 1, 0], //52
 [0, 9, 0, 1], //53
 [0, 9, 1, 1], //54
 [1, 9, 0, 0], //55
 [1, 9, 1, 0], //56
 [1, 9, 1, 1], //57
 [4, 10, 0, 0], //58
 [5, 10, 0, 0], //59
 [5, 12, 0, 0], //60
];
```

## Form elements

pdf2json reads text inputs, check boxes, radio buttons, drop-down lists, link buttons and signatures from AcroForm PDFs. Buttons are only supported as link buttons, which open a URL.

Form elements are part of the page they belong to: check boxes and radio buttons are in 'Boxsets', all others are in 'Fields'. 'TI' is the tab index, numbered from 0 per document in page order.

An object in 'Boxsets' is either a check box, with one element in 'boxes', or a radio button group, with several. 'checked' tells whether a check box or radio button is selected; it is not present for a check box without a value.

This example has one check box (F8888) and one radio button group (ACC):

```javascript
Boxsets: [
 {
  // check box: one element in boxes
  boxes: [
   {
    style: 48,
    T: { Name: "box", TypeInfo: {} },
    id: { Id: "F8888", EN: 0 },
    TI: 39,
    AM: 0,
    x: 47,
    y: 40,
    w: 3,
    h: 1,
    checked: true
   }
  ]
 },
 {
  // radio button group: several elements in boxes
  boxes: [
   {
    style: 48,
    T: { Name: "box", TypeInfo: {} },
    id: { Id: "ACCC", EN: 0 },
    TI: 43,
    AM: 0,
    x: 54,
    y: 41,
    w: 3,
    h: 1,
    checked: true
   },
   {
    style: 48,
    T: { Name: "box", TypeInfo: {} },
    id: { Id: "ACCS", EN: 0 },
    TI: 44,
    AM: 0,
    x: 67,
    y: 41,
    w: 3,
    h: 1,
    checked: false
   }
  ],
  id: { Id: "ACC", EN: 0 }
 }
]
```

'Fields' array contains parsed object for text input (Name: 'alpha'), drop down list (Name: 'alpha', but has 'PL' object which contains label array in 'PL.D' and value array in 'PL.V'; when a list box has several selected options, 'V' is an array of strings), link button (Name: 'link', linked URL is in 'FL.form.Id' field). Some examples:

Text input box example:

```javascript
{
 style: 48,
 T: {
  Name: "alpha",
  TypeInfo: { }
 },
 id: {
  Id: "p1_t40",
  EN: 0
 },
 TU: "alternative text", //for accessibility, added only when available from PDF stream.
 TI: 0,
 x: 6.19,
 y: 5.15,
 w: 30.94,
 h: 0.85,
 V: "field value" //only available when the text input box has value
},
```

'TU' (alternative text) is available for all form elements.

Drop down list box example:

```javascript
{
 x: 60,
 y: 11,
 w: 4,
 h: 1,
 style: 48,
 TI: 13,
 AM: 0,
 id: {
  Id: "ST",
  EN: 0
 },
 T: {
  Name: "alpha",
  TypeInfo: {
  }
 },
 PL: {
  V: [
   "",
   "AL",
   "AK"
  ],
  D: [
  "(no entry)",
  "Alabama",
  "Alaska"
  ]
 }
}
```

Link button example:

```javascript
{
 style: 48,
 T: {
  Name: "link"
 },
 FL: { form: { Id: "http://www.github.com" } },
 id: {
  Id: "quad8",
  EN: 0
 },
 TI: 0,
 x: 52.35,
 y: 28.35,
 w: 8.88,
 h: 0.85
}
```

The attribute mask 'AM' is 0 by default. It has 0x00000400 set when the field is read-only, and 0x00000010 when it is required. Example of a read-only field:

```javascript
{
 style: 48,
 T: {
  Name: "alpha",
  TypeInfo: { }
 },
 id: {
  Id: "p1_t40",
  EN: 0
 },
 TI: 0,
 AM: 1024, //If (AM & 0x00000400) set, it indicates this is a read-only field
 x: 6.19,
 y: 5.15,
 w: 30.94,
 h: 0.85
}
```

A signature field has the name 'signature'. If the field has been signed, the 'Sig' property will be present, and will contain any of the following signature details if available:

- 'Name' - Signer's name
- 'M' - Time of signing in [ISO 8601](https://en.wikipedia.org/wiki/ISO_8601) format
- 'Location' - Location of signing
- 'Reason' - Reason for signing
- 'ContactInfo' - Signer's contact information

Signature example:

```javascript
{
 style: 48,
 T: {
  Name: "signature",
  TypeInfo: {}
 },
 id: {
  Id: "SignatureFormField_1",
  EN: 0
 },
 TI: 0,
 AM: 16,
 x: 5.506,
 y: 31.394,
 w: 14.367,
 h: 4.241,
 Sig: {
  Name: "Signer Name",
  M: "2022-03-15T19:17:34-04:00"
 }
}
```

### Text input formats

The format set for a text input in Acrobat (Properties => Format) is detected and set as the field's 'T.Name':

- `number`
- `percent`
- `ssn`, `zip` and `phone`
- `date`, with the date format in 'MV', such as `mm/dd/yyyy`
- `mask`, for Format => Special => Arbitrary Mask, with the mask in 'MV' (up to 63 characters)

Some examples of masks:

- 9999: 4 digit PIN field
- 99-9999999: formatted 9 digit EIN number
- aaa: 3 letters input

By convention, a mask of one character has this meaning:

- a: letters only
- n: digits only, without number formatting
- d: digits only, with number formatting and one decimal point
- -: negative number only, with number formatting
- +: positive number only, with number formatting

All other fields, including those with a custom format, have the name `alpha`.

Example of a 'number' field:

```javascript
{
 style: 48,
 T: {
  Name: "number",
  TypeInfo: { }
 },
 id: {
  Id: "FAGI",
  EN: 0
 },
 TI: 0,
 x: 68.35,
 y: 22.43,
 w: 21.77,
 h: 1.08
},
```

Example of a 'date' field:

```javascript
{
 style: 48,
 T: {
  Name: "date",
  TypeInfo: { }
 },
 id: {
  Id: "Your Birth Date",
  EN: 0
 },
 TI: 0,
 AM: 0,
 MV: "mm/dd/yyyy",
 x: 33.43,
 y: 20.78,
 w: 5.99,
 h: 0.89
},
```

## Text styles

Each text run has its exact style in 'TS'. When that style is also in the [style dictionary](#dictionaries), 'S' is its index there, otherwise 'S' is -1.

'TS' is an array with these elements:

- Font face ID, the index in the font face dictionary
- Font size
- 1 when bold, otherwise 0
- 1 when italic, otherwise 0

For example, the following is a text block data in the parsing result:

```javascript
{
 x: 7.11,
 y: 2.47,
 w: 1.6,
 clr: 0,
 A: "left",
 R: [
  {
   T: "Modesty PDF Parser NodeJS",
   S: -1,
   TS: [0, 15, 1, 0]
  }
 ]
},
```

Here the font face is 0 ("quicktype,arial,helvetica,sans-serif"), the size is 15, and the text is bold but not italic.

### Rotated text

When text is rotated, its text run has the rotation angle in degrees in 'RA':

```javascript
{
 x: 7.11,
 y: 2.47,
 w: 1.6,
 clr: 0,
 A: "left",
 R: [
  {
   T: "Modesty PDF Parser NodeJS",
   S: -1,
   TS: [0, 15, 1, 0],
   RA: 90
  }
 ]
},
```

## How it works

pdf2json changes or replaces the parts that enables it to run in Node.js instead of a browser environment:

- **File loading**: PDF files are read with Node's file system instead of XHR.
- **XML metadata**: parsed by a small built-in XML parser instead of `DOMParser`.
- **Web worker**: parsing runs in the same thread, with PDF.js' "fake worker".
- **Canvas**: `PDFCanvas` implements the HTML5 Canvas API, but writes text, lines and fills to a JavaScript object instead of drawing them.
- **DOM and fonts**: screen rendering and font downloads are left out; font information is read for the output.

## Known issues

- **Images and embedded fonts** are not extracted. Scanned PDFs have no text to extract, pdf2json does no OCR.
- **Font families** are mapped to the closest entry of the [style dictionary](#dictionaries), so text may look different from the original when output rendered.
- **Text blocks** can be split in the middle of a word, depending on how the PDF was made. Use `getMergedTextBlocksIfNeeded()` or the `-m` flag to merge them.
- **Some encryption algorithms** are not supported, and raise `pdfParser_dataError`.

## Run the tests

From a clone of the repository:

```terminal
npm ci
npm run build
npm test
```

The tests use the built bundles, so run `npm run build` again after every source change. It also runs the lint, format and type checks (`npm run check`). `npm test` needs [Deno](https://deno.com/) and [Bun](https://bun.sh/) installed; without them, run the first three commands below:

| Command | What it does |
|---------|--------------|
| `npm run test:unit` | Runs the unit tests in `test/_test_*.cjs` with the CommonJS bundle |
| `npm run parse-r` | Parses one form with the stream API |
| `npm run parse-fd` | Parses 165 federal tax forms with the stream API |
| `npm run test:deno`, `npm run test:bun` | Parse the same forms on Deno and Bun |
| `npm run test:forms` | Parses 250 forms from 9 agencies |
| `npm run test:misc` | Parses 22 PDFs from bug reports; 16 must succeed and 6 must fail |

Output files are written to `test/target`. To parse the forms of one agency, pass its directory name under `test/pdf`:

```terminal
cd test
bash p2j.one.sh va form
```

The six failures expected from `npm run test:misc` are:

- _bad XRef entry_ for `i200_err_test.pdf`
- _unsupported encryption algorithm_ for `i43_err_encrypted.pdf`
- _Invalid XRef stream header_ for `i243_err_file_anon.pdf` and `i274_err.pdf`
- _Missing endstream or invalid stream_ for `i306_err_invalid.pdf`
- _Bad encoding in flate stream_ for `i373_err_broken.pdf`

## Run in a RESTful web service

See [p2jsvc](https://github.com/modesty/p2jsvc), a RESTful web service for pdf2json.

## Contributing

Pull requests must pass `npm run build` and `npm test`. Coding conventions are enforced by `npm run lint`. Participants are expected to honor the [code of conduct](https://www.contributor-covenant.org/).

## License

Licensed under the [Apache License Version 2.0](https://github.com/modesty/pdf2json/blob/master/license.txt).

## Support

I'm currently running this project in my spare time. Thanks all for your [stars](https://github.com/modesty/pdf2json/stargazers) and [supports](https://www.paypal.com/cgi-bin/webscr?cmd=_donations&business=modestyZ%40gmail%2ecom&lc=GB&item_name=modesty%20zhang&item_number=git%40github%2ecom%3amodesty%2fpdf2json%2egit&currency_code=USD&bn=PP%2dDonationsBF%3abtn_donate_SM%2egif%3aNonHosted).

[![Twitter Follow](https://img.shields.io/twitter/follow/modestyqz?style=social)](https://x.com/modestyqz)
