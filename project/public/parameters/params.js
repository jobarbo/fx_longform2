//* PARAMS *//
fx = $fx;
fxhash = $fx.hash;
fxrand = $fx.rand;
rand = fxrand;
features = $fx.getFeatures();
seed = parseInt(fxrand() * 10000000);

// ============================================================================
// RUNTIME UI PARAMETERS (EXLIBRIS-style control panel)
// ============================================================================
// Keep options centralized here. Sketch + UI read from this object.
window.PARAMS_UI = window.PARAMS_UI ?? {
	// ---- Available options (drives the UI dropdowns) ----
	options: {
		populations: [100000, 300000, 500000, 1000000, 1500000, 2500000, 3500000],
		particleSizes: [0.25, 0.35, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0],
		horizontalSpeeds: ["veryFast", "fast", "standard", "slow", "snail"],
		verticalSpeeds: ["veryFast", "fast", "standard", "slow", "snail"],
		innerFlowLevels: ["low", "standard", "medium", "high"],
		outerFlowLevels: ["low", "standard", "medium", "high"],
		horizontalPatternIntensities: ["low", "normal", "high", "intense", "extreme"],
		verticalPatternIntensities: ["low", "normal", "high", "intense", "extreme"],
		octaveLevels: [1, 2, 3, 4, 5],
		printDPIs: [1, 2, 3, 4, 5],
		exposures: [5, 10, 15, 20, 25, 30, 35],
		presentations: ["off", "on", "horizontal"],
		externalFrame: ["on", "off"],
		// off = raw drawing while the piece renders, shaders once it is complete
		shadersWhileRendering: ["on", "off"],
		swirlIndex: ["none", "low", "medium", "high", "veryHigh", "extreme"],
		zigzag: ["hairline", "fine", "normal", "large", "XL"],
		noiseScale: ["low", "medium", "high", "intense", "extreme"],
		palettes: [], // filled once palettes are loaded
		paletteDirections: ["default", "reversed"],
		paletteModes: ["oklch", "oklab", "lch", "lab", "hsl", "rgb", "lrgb"], // chroma.scale interpolation modes
	},

	// ---- Lookup maps (single source of truth for every enum → value) ----
	maps: {
		swirl: {none: 0.3, low: 10, medium: 100, high: 500, veryHigh: 1000, extreme: 2000},
		zigzag: {hairline: 0.0018, fine: 0.003, normal: 0.005, large: 0.007, XL: 0.009},
		noiseScale: {low: 1, medium: 2, high: 4, intense: 6, extreme: 8},
		patternIntensity: {low: 15, normal: 10, high: 5, intense: 1, extreme: 0.1},
		speed: {
			veryFast: 0.015,
			fast: 0.025,
			standard: 0.045,
			slow: 0.075,
			snail: 0.5,
		},
		innerFlow: {
			low: -1,
			standard: 0,
			medium: 2,
			high: 5,
		},
		outerFlow: {
			low: -1,
			standard: 0,
			medium: 2,
			high: 5,
		},
	},

	// ---- Current selections (string keys or plain numbers) ----
	current: {
		population: 500000,
		particleSize: 0.75,
		horizontalSpeed: "standard",
		verticalSpeed: "standard",
		innerFlowLevel: "standard",
		outerFlowLevel: "standard",
		horizontalPatternIntensity: "normal",
		verticalPatternIntensity: "normal",
		octaveLevel: 1,
		paletteName: "",
		paletteDirection: "default",
		printDPI: 2,
		exposure: 25,
		presentation: "off",
		externalFrame: "on",
		shadersWhileRendering: "on",
		swirlIndex: "none",
		horizontalZigzag: "normal",
		verticalZigzag: "normal",
		noiseScale1: "medium",
		noiseScale2: "low",
		noiseScale3: "medium",
		noiseScale4: "medium",
	},

	// ---- UI metadata (drives ParamsPanel control generation) ----
	// kind / format are optional declarative hints for the reusable panel module
	ui: [
		{
			key: "paletteName",
			id: "param-palette",
			label: "Palette",
			optionsKey: "palettes", // populated via swatches:ready
			kind: "palette",
		},
		{
			key: "paletteDirection",
			id: "param-palette-direction",
			label: "Direction",
			optionsKey: "paletteDirections",
			section: "palette", // rendered inside the palette fieldset at the bottom of the panel
		},
		{
			key: "exposure",
			id: "param-exposure",
			label: "Exposure (frames)",
			optionsKey: "exposures",
		},
		{
			key: "population",
			id: "param-population",
			label: "Population",
			optionsKey: "populations",
			format: "compactNumber",
		},
		{
			key: "particleSize",
			id: "param-particle-size",
			label: "Size",
			optionsKey: "particleSizes",
		},
		{
			key: "horizontalSpeed",
			id: "param-horizontal-speed",
			label: "Horizontal",
			optionsKey: "horizontalSpeeds",
			format: "camelToWords",
		},
		{
			key: "verticalSpeed",
			id: "param-vertical-speed",
			label: "Vertical",
			optionsKey: "verticalSpeeds",
			format: "camelToWords",
		},
		{
			key: "horizontalZigzag",
			id: "param-horizontal-zigzag",
			label: "Horizontal",
			optionsKey: "zigzag",
		},
		{
			key: "verticalZigzag",
			id: "param-vertical-zigzag",
			label: "Vertical",
			optionsKey: "zigzag",
		},
		{
			key: "horizontalPatternIntensity",
			id: "param-horizontal-pattern-intensity",
			label: "Horizontal",
			optionsKey: "horizontalPatternIntensities",
		},
		{
			key: "verticalPatternIntensity",
			id: "param-vertical-pattern-intensity",
			label: "Vertical",
			optionsKey: "verticalPatternIntensities",
		},

		{
			key: "innerFlowLevel",
			id: "param-inner-flow",
			label: "Inner",
			optionsKey: "innerFlowLevels",
		},
		{
			key: "outerFlowLevel",
			id: "param-outer-flow",
			label: "Outer",
			optionsKey: "outerFlowLevels",
		},

		{
			key: "swirlIndex",
			id: "param-swirl-index",
			label: "Swirl",
			optionsKey: "swirlIndex",
		},
		{
			key: "noiseScale1",
			id: "param-noise-scale-1",
			label: "1",
			optionsKey: "noiseScale",
		},
		{
			key: "noiseScale2",
			id: "param-noise-scale-2",
			label: "2",
			optionsKey: "noiseScale",
		},
		{
			key: "noiseScale3",
			id: "param-noise-scale-3",
			label: "3",
			optionsKey: "noiseScale",
		},
		{
			key: "noiseScale4",
			id: "param-noise-scale-4",
			label: "4",
			optionsKey: "noiseScale",
		},
		{
			key: "octaveLevel",
			id: "param-octave-level",
			label: "Octave",
			optionsKey: "octaveLevels",
		},
		{
			key: "printDPI",
			id: "param-dpi",
			label: "Print DPI",
			optionsKey: "printDPIs",
		},
		{
			key: "externalFrame",
			id: "param-external-frame",
			label: "External frame",
			optionsKey: "externalFrame",
		},
		{
			key: "shadersWhileRendering",
			id: "param-shaders-while-rendering",
			label: "Live shaders",
			optionsKey: "shadersWhileRendering",
		},
		{
			key: "presentation",
			id: "param-presentation",
			label: "Presentation mode",
			optionsKey: "presentations",
			kind: "presentation",
		},
	],

	// ---- Resolved values (numeric/boolean — read by sketch + mover) ----
	resolved: {},

	lockedSeeds: null,
};

// Derives resolved numeric values from current selections.
// Call this once after any change to PARAMS_UI.current.
window.resolveParams = function resolveParams() {
	const {current, maps} = window.PARAMS_UI;
	// Mutate the *same* object so any `const` alias (CURRENT_PARAMS) stays live.
	Object.assign(window.PARAMS_UI.resolved, {
		population: current.population,
		particleSize: current.particleSize,
		horizontalSpeed: maps.speed[current.horizontalSpeed] ?? maps.speed.standard,
		verticalSpeed: maps.speed[current.verticalSpeed] ?? maps.speed.standard,
		innerFlowThreshold: maps.innerFlow[current.innerFlowLevel] ?? maps.innerFlow.standard,
		outerFlowThreshold: maps.outerFlow[current.outerFlowLevel] ?? maps.outerFlow.standard,
		octave: current.octaveLevel ?? 1,
		horizontalPatternIntensity: maps.patternIntensity[current.horizontalPatternIntensity] ?? maps.patternIntensity.normal,
		verticalPatternIntensity: maps.patternIntensity[current.verticalPatternIntensity] ?? maps.patternIntensity.normal,
		paletteName: current.paletteName,
		paletteDirection: current.paletteDirection ?? "default",
		printDPI: current.printDPI,
		exposure: current.exposure,
		presentation: current.presentation,
		showExternalFrame: current.externalFrame !== "off",
		shadersWhileRendering: current.shadersWhileRendering !== "off",
		swirlFactor: maps.swirl[current.swirlIndex] ?? maps.swirl.none,
		horizontalZigzagStrength: maps.zigzag[current.horizontalZigzag] ?? maps.zigzag.normal,
		verticalZigzagStrength: maps.zigzag[current.verticalZigzag] ?? maps.zigzag.normal,
		noiseScale1: maps.noiseScale[current.noiseScale1] ?? maps.noiseScale.medium,
		noiseScale2: maps.noiseScale[current.noiseScale2] ?? maps.noiseScale.low,
		noiseScale3: maps.noiseScale[current.noiseScale3] ?? maps.noiseScale.medium,
		noiseScale4: maps.noiseScale[current.noiseScale4] ?? maps.noiseScale.medium,
	});
};

// Populate resolved on first load.
window.resolveParams();

/** Groups the four noise-scale selects into one labelled row. */
// Controls that go together sit side by side in a titled block (a shader-panel
// drawer), placed where the block's first control was. Called once the panel
// is built (src/index.js). Palette rows stay in the palette creator fieldset.
const PARAM_GROUPS = [
	{title: "Particles", ids: ["param-exposure", "param-population", "param-particle-size"]},
	{title: "Speed", ids: ["param-horizontal-speed", "param-vertical-speed"]},
	{title: "Line pattern thickness", ids: ["param-horizontal-zigzag", "param-vertical-zigzag"]},
	{title: "Line pattern intensity", ids: ["param-horizontal-pattern-intensity", "param-vertical-pattern-intensity"]},
	{title: "Flow strength", ids: ["param-inner-flow", "param-outer-flow"]},
	{title: "Flow shape", ids: ["param-swirl-index", "param-octave-level"]},
	{title: "Noise scale", ids: ["param-noise-scale-1", "param-noise-scale-2", "param-noise-scale-3", "param-noise-scale-4"], compact: true},
	{title: "Output", ids: ["param-dpi", "param-external-frame", "param-shaders-while-rendering"]},
];

window.groupParamControls = function groupParamControls() {
	const form = document.querySelector(".controls-form");
	if (!form || form.querySelector(".param-group")) return;

	// Same markup as a shader panel drawer: <details> + summary + body
	for (const def of PARAM_GROUPS) {
		const rows = def.ids.map((id) => document.getElementById(id)?.closest(".select-row")).filter(Boolean);
		if (rows.length === 0) continue;

		const group = document.createElement("details");
		group.className = "shader-effects-panel__drawer param-group" + (def.compact ? " param-group--compact" : "");
		// Closed: one block open at a time (accordion, sketch.js)
		group.open = false;

		const summary = document.createElement("summary");
		summary.className = "shader-effects-panel__summary";
		const name = document.createElement("span");
		name.className = "shader-effects-panel__name";
		name.textContent = def.title;
		summary.appendChild(name);

		const controls = document.createElement("div");
		controls.className = "shader-effects-panel__body param-group__controls";
		controls.style.setProperty("--param-group-cols", String(rows.length));

		group.append(summary, controls);
		rows[0].before(group);
		rows.forEach((row) => controls.appendChild(row));
	}

	// Display only: also takes effect right away, without restarting the render
	document.getElementById("param-shaders-while-rendering")?.addEventListener("change", (e) => {
		if (typeof shaderEffects !== "undefined") shaderEffects.setApplyDuringSketch(e.target.value !== "off");
	});
};

const CURRENT_PARAMS = window.PARAMS_UI?.resolved ?? {};
console.log(CURRENT_PARAMS);

//* COMPOSITION TYPE DEFINITION *//
// CATEGORISE VARIABILITY INSIDE ARRAYS //

const complexityArr = [
	["1", 20],
	["2", 70],
	["3", 5],
	["4", 2],
	["5", 2],
	["6", 1],
];

const themeArr = [
	["bright", 0],
	["dark", 100],
];

const compositionArr = [
	["semiconstrained", 0],
	["constrained", 0],
	["compressed", 0],
	["unconstrained", 100],
];

const colorModeArr = [
	["monochrome", 100],
	["fixed", 0],
	["dynamic", 0],
	["iridescent", 0],
];

const strokestyleArr = [
	["thin", 100],
	["regular", 0],
	["bold", 0],
];

const clampvalueArr = [
	["0.0000015,0.25,0.25,0.0000015", 50],
	["0.0000015,0.025,0.025,0.0000015", 50],
	["0.00015,0.015,0.015,0.00015", 50],
	["0.15,0.00000015,0.15,0.0000015", 50],
	["0.0015,0.000015,0.0015,0.000015", 50],
	["0.05,0.05,0.05,0.05", 50],
	["0.15,0.15,0.15,0.15", 50],
	["0.015,0.015,0.015,0.015", 50],
	["0.0015,0.0015,0.0015,0.0015", 50],
	["0.0000015,0.0000015,0.0000015,0.0000015", 50],
];

// all input parameters are optional, they will be chosen at random if not passed into the function
function generate_composition_params(complexity, theme, composition, colormode, strokestyle, clampvalue) {
	// SET DEFAULTS IF NOT PASSED IN
	if (complexity === undefined) {
		complexity = weighted_choice(complexityArr);
	}

	if (theme === undefined) {
		theme = weighted_choice(themeArr);
	}

	if (composition === undefined) {
		composition = weighted_choice(compositionArr);
	}

	if (colormode === undefined) {
		colormode = weighted_choice(colorModeArr);
	}

	if (strokestyle === undefined) {
		strokestyle = weighted_choice(strokestyleArr);
	}

	if (clampvalue === undefined) {
		clampvalue = weighted_choice(clampvalueArr);
	}

	//* EXCEPTIONS AND OVER-RIDES *//
	// if necessary, add exceptions and over-rides here

	//* PACK PARAMETERS INTO OBJECT *//
	var composition_params = {
		complexity: complexity,
		theme: theme,
		composition: composition,
		colormode: colormode,
		strokestyle: strokestyle,
		clampvalue: clampvalue,
	};

	//* RETURN PARAMETERS *//
	return composition_params;
}
