import { transform } from "esbuild";

const PUBLIC_FIELDS = ["name", "version", "description", "homepage", "author", "license"];

// Only the fields pkInfo documents; the rest of package.json does not belong in the bundle.
const packageJson = () => ({
	name: "package-json",
	transform(code, id) {
		if (!id.endsWith("package.json")) return null;
		const pkg = JSON.parse(code);
		return {
			code: PUBLIC_FIELDS.map((k) => `export const ${k} = ${JSON.stringify(pkg[k])};`).join("\n"),
			map: { mappings: "" },
		};
	},
});

// Types are checked by `npm run typecheck`; this only compiles.
const compileTypes = () => ({
	name: "compile-types",
	resolveId(source, importer) {
		return importer?.endsWith(".ts") && source.startsWith("./")
			? this.resolve(source.replace(/\.js$/, ".ts"), importer, { skipSelf: true })
			: null;
	},
	transform: (code, id) =>
		id.endsWith(".ts") ? transform(code, { loader: "ts", target: "node22", sourcemap: true, sourcefile: id }) : null,
});

const minifyChunk = () => ({
	name: "minify",
	renderChunk: (code) => transform(code, { minify: true, target: "node22", format: "esm", sourcemap: true }),
});

const external = [
	"process",
	"console",
	"fs",
	"util",
	"fs/promises",
	"events",
	"path",
	"url",
	"buffer",
	"stream",
	/^node:.*/,
];

export default [
	// Build 1: Main library bundle (pdfparser.js -> dist/)
	// Must complete before Build 2, as the CLI imports from dist/pdfparser.js
	{
		input: "./pdfparser.js",
		external,
		output: [
			{
				file: "dist/pdfparser.cjs",
				format: "cjs",
				sourcemap: true,
			},
			{
				file: "dist/pdfparser.js",
				format: "es",
				sourcemap: true,
			},
		],
		treeshake: false, // Required: PDF.js base has global side effects that tree-shaking would break
		plugins: [packageJson()],
	},
	// Build 2: CLI bundle (src/cli/ -> bin/cli/)
	// Depends on Build 1: imports dist/pdfparser.js as external at runtime
	{
		input: "./src/cli/p2jcli.ts",
		external: [...external, "../../dist/pdfparser.js"],
		output: [
			{
				file: "bin/cli/pdfparser_cli.js",
				format: "es",
				sourcemap: true,
			},
		],
		treeshake: true,
		plugins: [compileTypes(), minifyChunk()],
	},
];
