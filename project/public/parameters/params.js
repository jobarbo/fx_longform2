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
// Same controls as retro-futura, as multipliers on the active config ("config" = keep the config value).
window.PARAMS_UI = window.PARAMS_UI ?? {
	// ---- Available options (drives the UI dropdowns) ----
	options: {
		configs: Object.keys(LIGNIS_CONFIGS),
		ratios: ["original", "window", "square", "5:4", "4:3", "A4", "3:2", "16:9", "2:1", "3:1"],
		orientations: ["vertical", "horizontal"],
		// Long edge of the exported image in pixels ("auto" = window size × Print DPI)
		resolutions: ["auto", 2000, 3000, 4000, 5000, 6000, 8000],
		reentryModes: ["degrade", "ligne"],
		// Re-entry band, one control per mode (see maps.lineThickness / maps.gradientWidth)
		lineThicknesses: ["config", "thread", "hairline", "fine", "light", "normal", "medium", "bold", "heavy", "massive"],
		gradientWidths: ["config", "sliver", "tight", "soft", "normal", "broad", "wide", "veryWide", "huge", "flood"],
		// First frame drawn: -1 also draws the particles' starting positions, 0 skips them
		startFrames: [-1, 0],
		populations: ["config", 100000, 300000, 500000, 1000000, 1500000, 2500000, 3500000],
		particleSizes: ["config", 0.25, 0.35, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0],
		horizontalSpeeds: ["veryFast", "fast", "standard", "slow", "snail"],
		verticalSpeeds: ["veryFast", "fast", "standard", "slow", "snail"],
		flowModes: ["config", "sine", "noise", "noiseSine"],
		edgeSoftness: ["config", "hard", "crisp", "soft", "smooth", "melted"],
		zzRules: ["config", "half", "sym", "cross", "abs", "raw"],
		outerFlowLevels: ["low", "standard", "medium", "high"],
		// UV_MODES (mover.js): how un/vn are mapped onto the bounds → u, v
		uvModes: ["config", "introverted", "extroverted", "equilibrium"],
		// uv.inner: dead zone around 0 of the map() input (absolute value, < span)
		uvInners: ["config", 0.000001, 0.0001, 0.001, 0.01, 0.1, 0.5],
		horizontalPatternIntensities: ["low", "normal", "high", "intense", "extreme"],
		verticalPatternIntensities: ["low", "normal", "high", "intense", "extreme"],
		octaveLevels: ["config", 1, 2, 3, 4, 5],
		printDPIs: [1, 2, 3, 4, 5],
		exposures: ["config", 5, 10, 15, 20, 25, 30, 35],
		presentations: ["off", "on", "horizontal"],
		externalFrame: ["on", "off"],
		// off = raw drawing while the piece renders, shaders once it is complete
		shadersWhileRendering: ["on", "off"],
		swirlIndex: ["none", "low", "medium", "high", "veryHigh", "extreme"],
		zigzag: ["hairline", "fine", "normal", "large", "XL"],
		noiseScale: ["low", "medium", "high", "intense", "extreme"],
		palettes: [],
		paletteDirections: ["default", "reversed"],
	},

	// ---- Lookup maps (enum → multiplier) ----
	maps: {
		// Long edge ÷ short edge (original = CANVAS_CONFIG.ARTWORK_RATIO, sketch.js)
		ratio: {square: 1, "5:4": 5 / 4, "4:3": 4 / 3, A4: Math.SQRT2, "3:2": 3 / 2, "16:9": 16 / 9, "2:1": 2, "3:1": 3},
		// Added to flow.a1/a2 (domain-warp strength). The warp noise moves points by
		// ±0.5·a px over a ~500 px wavelength, so it needs hundreds to show.
		swirl: {none: 0, low: 25, medium: 75, high: 150, veryHigh: 300, extreme: 600},
		zigzag: {hairline: 0.36, fine: 0.6, normal: 1, large: 1.4, XL: 1.8},
		noiseScale: {low: 1, medium: 2, high: 4, intense: 6, extreme: 8},
		// Divides zz.mapRange (like retro-futura): the ZZ saturates against the
		// bounds sooner, so the pattern hardens without speeding the particles up.
		patternIntensity: {low: 0.67, normal: 1, high: 2, intense: 10, extreme: 100},
		// Multiplies bounds.input: how wide the pNoise bounds blend from min to max
		edgeSoftness: {hard: 0.01, crisp: 0.25, soft: 10, smooth: 40, melted: 100},
		speed: {veryFast: 0.33, fast: 0.56, standard: 1, slow: 1.67, snail: 11.1},
		outerFlow: {low: 0.5, standard: 1, medium: 2, high: 5},
		// ligne: multiplier on the mode's thin fixed band (0.0075, or the config's own line)
		lineThickness: {thread: 0.1, hairline: 0.25, fine: 0.5, light: 0.75, normal: 1, medium: 1.5, bold: 2, heavy: 4, massive: 8},
		// dégradé: [min, max] band it starts from before shrinking (normal = OG's)
		gradientWidth: {
			sliver: [0.003, 0.01],
			tight: [0.008, 0.025],
			soft: [0.015, 0.045],
			normal: LIGNIS_CONFIGS.og.wrap.reentry,
			broad: [0.03, 0.11],
			wide: [0.04, 0.14],
			veryWide: [0.07, 0.25],
			huge: [0.1, 0.4],
			flood: [0.15, 0.6],
		},
	},

	// ---- Current selections (string keys or plain numbers) ----
	current: {
		config: DEFAULT_CONFIG_ID,
		ratio: "original",
		orientation: "vertical",
		resolution: "auto",
		reentry: "degrade",
		lineThickness: "config",
		gradientWidth: "config",
		startFrame: 0,
		population: "config",
		particleSize: "config",
		horizontalSpeed: "standard",
		verticalSpeed: "standard",
		flowMode: "config",
		edgeSoftness: "config",
		zzRule: "config",
		outerFlowLevel: "standard",
		uvMode: "config",
		uvInner: "config",
		horizontalPatternIntensity: "normal",
		verticalPatternIntensity: "normal",
		octaveLevel: "config",
		paletteName: "",
		paletteDirection: "default",
		printDPI: 2,
		exposure: "config",
		presentation: "off",
		externalFrame: "off",
		shadersWhileRendering: "on",
		swirlIndex: "none",
		horizontalZigzag: "normal",
		verticalZigzag: "normal",
		noiseScale1: "low",
		noiseScale2: "low",
		noiseScale3: "low",
		noiseScale4: "low",
	},

	// ---- UI metadata (drives ParamsPanel control generation) ----
	ui: [
		{key: "config", id: "param-config", label: "Config", optionsKey: "configs", format: (id) => configLabel(id)},
		{key: "ratio", id: "param-ratio", label: "Ratio", optionsKey: "ratios", manual: "long ÷ short", format: (k) => (k === "window" ? "browser window" : k)},
		{key: "orientation", id: "param-orientation", label: "Orientation", optionsKey: "orientations"},
		{key: "paletteName", id: "param-palette", label: "Palette", optionsKey: "palettes", kind: "palette"},
		{key: "paletteDirection", id: "param-palette-direction", label: "Direction", optionsKey: "paletteDirections"},
		{key: "reentry", id: "param-reentry", label: "Mode", optionsKey: "reentryModes", format: (mode) => (mode === "degrade" ? "dégradé" : mode)},
		{key: "lineThickness", id: "param-line-thickness", label: "Line thickness", optionsKey: "lineThicknesses", manual: "× band", format: (k) => (k === "config" ? k : presetLabel(k, `×${window.PARAMS_UI.maps.lineThickness[k]}`))},
		{key: "gradientWidth", id: "param-gradient-width", label: "Gradient width", optionsKey: "gradientWidths", format: (k) => (k === "config" ? k : presetLabel(k, window.PARAMS_UI.maps.gradientWidth[k].join("–")))},
		{key: "startFrame", id: "param-start-frame", label: "Start frame", optionsKey: "startFrames"},
		{key: "exposure", id: "param-exposure", label: "Exposure (frames)", optionsKey: "exposures", manual: "frames"},
		{key: "population", id: "param-population", label: "Population", optionsKey: "populations", manual: "particles", format: "compactNumber"},
		{key: "particleSize", id: "param-particle-size", label: "Size", optionsKey: "particleSizes", manual: "size"},
		{key: "horizontalSpeed", id: "param-horizontal-speed", label: "Horizontal", optionsKey: "horizontalSpeeds", manual: "× xDiv", format: "camelToWords"},
		{key: "verticalSpeed", id: "param-vertical-speed", label: "Vertical", optionsKey: "verticalSpeeds", manual: "× yDiv", format: "camelToWords"},
		{key: "horizontalZigzag", id: "param-horizontal-zigzag", label: "Horizontal", optionsKey: "zigzag", manual: "× ku"},
		{key: "verticalZigzag", id: "param-vertical-zigzag", label: "Vertical", optionsKey: "zigzag", manual: "× kv"},
		{key: "horizontalPatternIntensity", id: "param-horizontal-pattern-intensity", label: "Horizontal", optionsKey: "horizontalPatternIntensities", manual: "÷ mapRange"},
		{key: "verticalPatternIntensity", id: "param-vertical-pattern-intensity", label: "Vertical", optionsKey: "verticalPatternIntensities", manual: "÷ mapRange"},
		{key: "zzRule", id: "param-zz-rule", label: "Rule", optionsKey: "zzRules"},
		{key: "flowMode", id: "param-flow-mode", label: "Mode", optionsKey: "flowModes"},
		{key: "outerFlowLevel", id: "param-outer-flow", label: "Span", optionsKey: "outerFlowLevels", manual: "× span"},
		{key: "uvMode", id: "param-uv-mode", label: "UV mode", optionsKey: "uvModes"},
		{key: "uvInner", id: "param-uv-inner", label: "Inner", optionsKey: "uvInners", manual: "inner"},
		{key: "edgeSoftness", id: "param-edge-softness", label: "Edge softness", optionsKey: "edgeSoftness", manual: "× input", format: (k) => (k === "config" ? k : presetLabel(k, `×${window.PARAMS_UI.maps.edgeSoftness[k]}`))},
		{key: "swirlIndex", id: "param-swirl-index", label: "Swirl", optionsKey: "swirlIndex", manual: "+ a1/a2"},
		{key: "octaveLevel", id: "param-octave-level", label: "Octave", optionsKey: "octaveLevels", manual: "octaves"},
		{key: "noiseScale1", id: "param-noise-scale-1", label: "1", optionsKey: "noiseScale", manual: "×"},
		{key: "noiseScale2", id: "param-noise-scale-2", label: "2", optionsKey: "noiseScale", manual: "×"},
		{key: "noiseScale3", id: "param-noise-scale-3", label: "3", optionsKey: "noiseScale", manual: "×"},
		{key: "noiseScale4", id: "param-noise-scale-4", label: "4", optionsKey: "noiseScale", manual: "×"},
		{key: "resolution", id: "param-resolution", label: "Long edge (px)", optionsKey: "resolutions", manual: "pixels"},
		{key: "printDPI", id: "param-dpi", label: "Print DPI", optionsKey: "printDPIs", manual: "density"},
		{key: "externalFrame", id: "param-external-frame", label: "External frame", optionsKey: "externalFrame"},
		{key: "shadersWhileRendering", id: "param-shaders-while-rendering", label: "Live shaders", optionsKey: "shadersWhileRendering"},
		{key: "presentation", id: "param-presentation", label: "Presentation mode", optionsKey: "presentations", kind: "presentation"},
	],

	// ---- Resolved values ----
	resolved: {},

	lockedSeeds: null,
};

function configLabel(id) {
	const cfg = LIGNIS_CONFIGS[id];
	return cfg ? `${cfg.family} · ${cfg.label}` : id;
}

// String choice ("config" = keep the config's own)
function choiceOverride(value, fallback) {
	return value && value !== "config" ? value : fallback;
}

// Preset key → its map value; a number (manual panel value) is used as is
function lookup(map, value, fallback) {
	if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
	return map[value] ?? fallback;
}

function configOverride(value, fallback) {
	const num = Number(value);
	return value === "config" || !Number.isFinite(num) ? fallback : num;
}

// "veryWide", "0.07–0.25" → "very wide (0.07–0.25)"
function presetLabel(key, value) {
	const name = String(key).replace(/([A-Z])/g, " $1").toLowerCase();
	return `${name} (${value})`;
}

// Band where wrapped particles re-enter, curated per mode.
// "config" keeps the config's own band when it is of that mode (a fixed line,
// or a dégradé that shrinks), else the mode's default (0.0075 line / OG band).
function resolveReentryBand(current, maps, base, reentry) {
	if (current.reentry === "ligne") {
		const k = lookup(maps.lineThickness, current.lineThickness, 1);
		const band = reentry.wrap.reentry;
		return Array.isArray(band) ? band.map((r) => r * k) : band * k;
	}
	if (current.gradientWidth === "config" || !maps.gradientWidth[current.gradientWidth]) {
		return base.motion.reentryDecay ? base.wrap.reentry : maps.gradientWidth.normal;
	}
	return maps.gradientWidth[current.gradientWidth];
}

// Read by Mover / INIT, mutated in place
const ACTIVE_CONFIG = {};

function resolveActiveConfig(current, maps) {
	const base = LIGNIS_CONFIGS[current.config] ?? LIGNIS_CONFIGS[DEFAULT_CONFIG_ID];
	const speedX = lookup(maps.speed, current.horizontalSpeed, 1);
	const speedY = lookup(maps.speed, current.verticalSpeed, 1);
	const swirl = lookup(maps.swirl, current.swirlIndex, 0);
	const intensityU = lookup(maps.patternIntensity, current.horizontalPatternIntensity, 1);
	const intensityV = lookup(maps.patternIntensity, current.verticalPatternIntensity, 1);
	const zigzagU = lookup(maps.zigzag, current.horizontalZigzag, 1);
	const zigzagV = lookup(maps.zigzag, current.verticalZigzag, 1);
	const noiseScales = [current.noiseScale1, current.noiseScale2, current.noiseScale3, current.noiseScale4].map((level) => lookup(maps.noiseScale, level, 1));
	// dégradé = OG re-entry: wide band [0.025, 0.08] that shrinks over the frames.
	// ligne = a thin fixed band: the config's own when it already is one (legacy,
	// Equilibrium, Gridfall…), else the line from before the dégradé commit
	// (6933e54), kept by "Larger composition": 0.0075, no decay.
	const reentry = current.reentry !== "ligne" ? LIGNIS_CONFIGS.og : base.motion.reentryDecay ? LIGNIS_CONFIGS.larger : base;
	const reentryBand = resolveReentryBand(current, maps, base, reentry);

	const resolved = defineConfig(base, {
		flow: {
			mode: choiceOverride(current.flowMode, base.flow.mode),
			octave: configOverride(current.octaveLevel, base.flow.octave),
			a1: base.flow.a1 + swirl,
			a2: base.flow.a2 + swirl,
		},
		noise: {noiseScale: base.noise.noiseScale.map((ns, i) => ns * noiseScales[i])},
		bounds: {
			// Octave also drives the bounds noise: that is where extra octaves show
			octave: configOverride(current.octaveLevel, base.bounds.octave),
			input: base.bounds.input * lookup(maps.edgeSoftness, current.edgeSoftness, 1),
		},
		uv: {
			mode: choiceOverride(current.uvMode, base.uv.mode),
			inner: configOverride(current.uvInner, base.uv.inner),
			span: base.uv.span * lookup(maps.outerFlow, current.outerFlowLevel, 1),
		},
		zz: {
			rule: choiceOverride(current.zzRule, base.zz.rule),
			ku: base.zz.ku * zigzagU,
			kv: base.zz.kv * zigzagV,
			kNeg: base.zz.kNeg === null ? null : base.zz.kNeg * zigzagU,
			// Raw-ZZ configs (mapRange null) have no range: intensity has no effect there
			mapRangeU: base.zz.mapRange ? base.zz.mapRange / intensityU : null,
			mapRangeV: base.zz.mapRange ? base.zz.mapRange / intensityV : null,
		},
		motion: {xDiv: base.motion.xDiv * speedX, yDiv: base.motion.yDiv * speedY, reentryDecay: reentry.motion.reentryDecay},
		wrap: {reentry: reentryBand},
		render: {
			particleSize: configOverride(current.particleSize, base.render.particleSize),
			particleNum: configOverride(current.population, base.render.particleNum),
			maxFrames: configOverride(current.exposure, base.render.maxFrames),
		},
	});

	for (const key of Object.keys(ACTIVE_CONFIG)) delete ACTIVE_CONFIG[key];
	Object.assign(ACTIVE_CONFIG, resolved, {id: LIGNIS_CONFIGS[current.config] ? current.config : DEFAULT_CONFIG_ID});
}

// Long ÷ short edge, "window" = the browser window's shape, or null = the artwork's original ratio
function resolveRatio(value, maps) {
	if (value === "window") return value;
	const r = lookup(maps.ratio, value, null);
	if (!(r > 0)) return null;
	return Math.min(Math.max(r, 1 / r), 10);
}

// Long edge in pixels, or null = Print DPI
function resolveResolution(value) {
	const px = Number(value);
	return px > 0 ? Math.max(200, Math.round(px)) : null;
}

window.resolveParams = function resolveParams() {
	const {current, maps} = window.PARAMS_UI;
	Object.assign(window.PARAMS_UI.resolved, {
		config: current.config,
		ratio: resolveRatio(current.ratio, maps),
		orientation: current.orientation === "horizontal" ? "horizontal" : "vertical",
		resolution: resolveResolution(current.resolution),
		reentry: current.reentry,
		startFrame: current.startFrame === -1 ? -1 : 0,
		paletteName: current.paletteName,
		paletteDirection: current.paletteDirection ?? "default",
		printDPI: configOverride(current.printDPI, 2),
		presentation: current.presentation,
		showExternalFrame: current.externalFrame === "on",
		shadersWhileRendering: current.shadersWhileRendering !== "off",
	});
	resolveActiveConfig(current, maps);
};

window.resolveParams();

// Controls that go together sit side by side in a titled block, placed where
// the block's first control was. Called once the panel is built (src/index.js).
const PARAM_GROUPS = [
	{title: "Format", ids: ["param-ratio", "param-orientation"]},
	{title: "Palette", ids: ["param-palette", "param-palette-direction"]},
	{title: "Re-entry (ligne / dégradé)", ids: ["param-reentry", "param-line-thickness", "param-gradient-width"]},
	{title: "Frames", ids: ["param-start-frame", "param-exposure"]},
	{title: "Particles", ids: ["param-population", "param-particle-size"]},
	{title: "Speed", ids: ["param-horizontal-speed", "param-vertical-speed"]},
	{title: "Line pattern thickness", ids: ["param-horizontal-zigzag", "param-vertical-zigzag"]},
	{title: "Line pattern intensity", ids: ["param-zz-rule", "param-horizontal-pattern-intensity", "param-vertical-pattern-intensity"]},
	{title: "Flow field", ids: ["param-flow-mode", "param-edge-softness"]},
	{title: "UV mapping", ids: ["param-uv-mode", "param-outer-flow", "param-uv-inner"]},
	{title: "Flow shape", ids: ["param-swirl-index", "param-octave-level"]},
	{title: "Noise scale", ids: ["param-noise-scale-1", "param-noise-scale-2", "param-noise-scale-3", "param-noise-scale-4"], compact: true},
	{title: "Output", ids: ["param-resolution", "param-dpi", "param-external-frame", "param-shaders-while-rendering"], columns: 2},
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
		controls.style.setProperty("--param-group-cols", String(def.columns ?? rows.length));

		group.append(summary, controls);
		rows[0].before(group);
		rows.forEach((row) => controls.appendChild(row));
	}

	// Only the active re-entry mode's control is editable
	document.getElementById("param-reentry")?.addEventListener("change", syncReentryControls);
	window.addEventListener("render:started", syncReentryControls); // after Apply / JSON import
	syncReentryControls();

	setupFormatControls();

	// Display only: also takes effect right away, without restarting the render
	document.getElementById("param-shaders-while-rendering")?.addEventListener("change", (e) => {
		if (typeof shaderEffects !== "undefined") shaderEffects.setApplyDuringSketch(e.target.value !== "off");
	});

	// "config" options show the selected config's own value (before Apply too)
	form.addEventListener("change", (e) => {
		if (e.target?.id === "param-config") syncConfigLabels();
	});
	window.addEventListener("render:started", syncConfigLabels);
	syncConfigLabels();
};

// Output size under Long edge / Print DPI, updated before Apply too
function setupFormatControls() {
	const ids = ["param-ratio", "param-orientation", "param-resolution", "param-dpi"];
	const [ratio, orientation, resolution, dpi] = ids.map((id) => document.getElementById(id));
	const form = ratio?.closest(".controls-form");
	if (!form || !dpi || typeof getOutputSize !== "function") return;

	const info = document.createElement("div");
	info.className = "param-group__info";
	dpi.closest(".select-row").after(info);

	const read = (select) => (select.value === "__manual__" ? Number(select.manualField.value.trim().replace(",", ".")) : select.value);
	const sync = () => {
		const target = resolveResolution(read(resolution));
		const size = getOutputSize({
			ratio: resolveRatio(read(ratio), window.PARAMS_UI.maps),
			orientation: orientation.value,
			resolution: target,
			printDPI: configOverride(read(dpi), 2),
		});
		const limited = target && Math.max(size.width, size.height) < target;
		info.textContent = `${size.width} × ${size.height} px${limited ? " (maximum for this window)" : ""}`;
		// The window gives its own orientation
		orientation.disabled = ratio.value === "window";
		// A fixed long edge replaces Print DPI
		dpi.disabled = !!target;
		if (dpi.manualField) dpi.manualField.disabled = !!target;
	};
	form.addEventListener("input", sync);
	form.addEventListener("change", sync);
	window.addEventListener("render:started", sync); // after Apply / JSON import
	window.addEventListener("resize", sync);
	sync();
}

// What "config" stands for, per control, for a given config
const CONFIG_VALUES = {
	// ligne band: the config's own fixed line, else the 0.0075 line (resolveActiveConfig)
	lineThickness: (base) => (base.motion.reentryDecay ? LIGNIS_CONFIGS.larger : base).wrap.reentry,
	gradientWidth: (base) => (base.motion.reentryDecay ? base.wrap.reentry : window.PARAMS_UI.maps.gradientWidth.normal),
	exposure: (base) => base.render.maxFrames,
	population: (base) => compactLabel(base.render.particleNum),
	particleSize: (base) => base.render.particleSize,
	flowMode: (base) => base.flow.mode,
	edgeSoftness: (base) => `input ${base.bounds.input}`,
	zzRule: (base) => base.zz.rule,
	uvMode: (base) => base.uv.mode,
	uvInner: (base) => base.uv.inner,
	octaveLevel: (base) => (base.flow.octave === base.bounds.octave ? base.flow.octave : `${base.flow.octave}/${base.bounds.octave}`),
};

function compactLabel(n) {
	return window.ParamsPanel?.FORMATTERS?.compactNumber ? window.ParamsPanel.FORMATTERS.compactNumber(n) : n;
}

function syncConfigLabels() {
	const configId = document.getElementById("param-config")?.value ?? window.PARAMS_UI.current.config;
	const base = LIGNIS_CONFIGS[configId] ?? LIGNIS_CONFIGS[DEFAULT_CONFIG_ID];
	for (const def of window.PARAMS_UI.ui) {
		const valueOf = CONFIG_VALUES[def.key];
		const option = valueOf && document.getElementById(def.id)?.querySelector('option[value="config"]');
		if (!option) continue;
		const value = valueOf(base);
		option.textContent = `config (${Array.isArray(value) ? value.join("–") : value})`;
	}
}

function syncReentryControls() {
	const ligne = document.getElementById("param-reentry")?.value === "ligne";
	const line = document.getElementById("param-line-thickness");
	const gradient = document.getElementById("param-gradient-width");
	if (line) line.disabled = !ligne;
	if (line?.manualField) line.manualField.disabled = !ligne;
	if (gradient) gradient.disabled = ligne;
}

const CURRENT_PARAMS = window.PARAMS_UI?.resolved ?? {};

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
