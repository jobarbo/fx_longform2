// ============================================================================
// CONFIGURATION CONSTANTS
// ============================================================================

// Shader effects toggle
const ENABLE_SHADERS = true;

// UI toggles
const SHOW_FPS_UI = false; // FPS overlay + FPS toggle button
const SHOW_DOWNLOAD_UI = false; // Download button (mounted in #controls)

// Dev panels — shader effects panel (key E)
const ENABLE_DEV_PANELS = true;
const PERSIST_SHADER_PANEL = true; // localStorage: keep shader panel edits across refresh
const PERSIST_CONTROLS_PANEL = true; // localStorage: keep Controls panel edits across refresh
const ENABLE_AUDIO = false; // false = no mic/chime input
const AUDIO_SOURCE = "microphone"; // "microphone" | "chime" (mic opens on first user gesture)

// Canvas sizing — FORCE_SIZE true uses FIXED_WIDTH/HEIGHT; false uses viewport + ARTWORK_RATIO + ORIENTATION
const CANVAS_CONFIG = {
	BASE_WIDTH: 1000,
	ARTWORK_RATIO: 1.21,
	ORIENTATION: "vertical", // "horizontal" | "vertical"
	ARTWORK_PADDING: 0.05,
	WRAP_PADDING_FACTOR: 0.0,
	SCALE_FACTOR_X: 1.0,
	SCALE_FACTOR_Y: 1.0,
	FORCE_SIZE: false,
	FIXED_WIDTH: 240,
	FIXED_HEIGHT: 228,
	PIXEL_DENSITY: 2,
	PIXEL_DENSITY_MOBILE: 1,
	SHADER_RENDER: {fitCanvas: false, matchArtwork: true, width: 1, height: 1},
	SHADER_ANIMATION_SPEED: 1.0,
};

// Aliases for Mover / legacy call sites
const WRAP_PADDING_FACTOR = CANVAS_CONFIG.WRAP_PADDING_FACTOR;
const BASE_PADDING = CANVAS_CONFIG.ARTWORK_PADDING;

// Particle size in canvas units at PARTICLE_DPI_REFERENCE density
// (curve + defaults in library/utils/utils.js → particleDensityScale)
const PARTICLE_DPI_REFERENCE = 4;
const PARTICLE_DPI_COMPENSATION = 0.7; // 0 = no compensation; omit either to use utils defaults

// Animation configuration (from ACTIVE_CONFIG)
let maxFrames = 25;
let particleNum = 500000;
let cycle = computeCycle(maxFrames, particleNum);

// Original batch size (1150 batches at 500k). It decides where the render stops, so
// changing it changes the image: speed goes through BATCHES_PER_FRAME instead.
function computeCycle(frames, population) {
	const divisor = Math.max(1, Math.round(1150 * Math.pow(population / 500000, 1.25)));
	return parseInt((frames * population) / divisor);
}

// Original batches drawn per screen frame. Above 2 the screen refresh is no longer the
// limit: 4 only made "og" choppier, not faster (M1 Max, 60 Hz).
const BATCHES_PER_FRAME = 2;

// Debug flags
let debugBounds = false;

// ============================================================================
// ARTWORK DIMENSIONS & SCALING
// ============================================================================

// Calculated at setup (for mover bounds / debugging)
let ARTWORK_ASPECT = 1;
let ARTWORK_CANVAS_WIDTH = 0;
let ARTWORK_CANVAS_HEIGHT = 0;
// Legacy global used by Mover wrap padding (height/width after layout)
let ARTWORK_RATIO = CANVAS_CONFIG.ARTWORK_RATIO;

// Calculated dimensions (set in setup())
let DIM; // Canvas dimension (min of canvas width/height)
let ORIGINAL_DIM; // DIM in the original format
let MULTIPLIER; // Scaling factor based on screen size
let CONFIG_MULTIPLIER = 1; // MULTIPLIER of the active config's layout
let W = window.innerWidth; // Window width
let H = window.innerHeight; // Window height
// Window size at load (set in setup()): Apply keeps it, so only the Format controls
// change the canvas
let viewportDim = Math.min(W, H);
const MAX_PIXEL_DENSITY = 8; // shaderPipeline.js clamps its buffers there
const MAX_CANVAS_AREA = 5760 * 5760; // Chrome silently shrinks a WebGL canvas above this

function getPixelDensity(format = CURRENT_PARAMS) {
	const isMobile = typeof isSafariMobile === "function" && isSafariMobile();
	if (isMobile) return CANVAS_CONFIG.PIXEL_DENSITY_MOBILE;
	if (format.resolution) {
		const {width: w, height: h} = getCanvasDimensions(format);
		// The canvas truncates to whole pixels: the margin avoids landing on 3999
		return Math.min((format.resolution + 0.001) / Math.max(w, h), Math.sqrt(MAX_CANVAS_AREA / (w * h)), MAX_PIXEL_DENSITY);
	}
	return format.printDPI ?? CANVAS_CONFIG.PIXEL_DENSITY;
}

// Exported image, in pixels
function getOutputSize(format = CURRENT_PARAMS) {
	const {width: w, height: h} = getCanvasDimensions(format);
	const density = getPixelDensity(format);
	return {width: Math.floor(w * density), height: Math.floor(h * density)};
}

function getCanvasDimensions({ratio, orientation} = CURRENT_PARAMS) {
	if (CANVAS_CONFIG.FORCE_SIZE) {
		return {
			width: CANVAS_CONFIG.FIXED_WIDTH,
			height: CANVAS_CONFIG.FIXED_HEIGHT,
		};
	}

	// Shape of the browser window, read at load and on each Apply
	if (ratio === "window") {
		const aspect = window.innerWidth / window.innerHeight || 1;
		orientation = aspect < 1 ? "vertical" : "horizontal";
		ratio = Math.max(aspect, 1 / aspect);
	}

	const layout = {
		orientation: orientation ?? CANVAS_CONFIG.ORIENTATION,
		ratio: ratio ?? Math.max(Number(CANVAS_CONFIG.ARTWORK_RATIO) || 1, 0.01),
		baseSize: CANVAS_CONFIG.BASE_WIDTH,
	};

	if (typeof computeArtworkLayout === "function") {
		const sized = computeArtworkLayout(viewportDim, layout);
		return {width: sized.width, height: sized.height};
	}

	// Fallback if artworkLayout.js is missing: ratio = long:short
	const r = layout.ratio;
	if (layout.orientation === "vertical") {
		return {width: viewportDim / r, height: viewportDim};
	}
	return {width: viewportDim, height: viewportDim / r};
}

/**
 * Equal absolute padding on every side.
 * ARTWORK_PADDING is a fraction of min(canvasW, canvasH); returns normalized {x, y}.
 */
function getArtworkPaddingNorm(canvasW = width, canvasH = height) {
	const pad = Math.max(0, Math.min(0.49, Number(CANVAS_CONFIG.ARTWORK_PADDING) || 0));
	const shortEdge = Math.min(canvasW, canvasH) || 1;
	const padPx = pad * shortEdge;
	return {
		x: padPx / (canvasW || 1),
		y: padPx / (canvasH || 1),
	};
}

/**
 * Resolve shader output framing from CANVAS_CONFIG.SHADER_RENDER.
 * With matchArtwork, width/height follow ARTWORK_RATIO + ORIENTATION (or FIXED_*).
 */
function resolveShaderRender() {
	const cfg = CANVAS_CONFIG.SHADER_RENDER || {};
	const fitCanvas = Boolean(cfg.fitCanvas);

	if (fitCanvas) {
		return {fitCanvas: true, width: cfg.width ?? 1, height: cfg.height ?? 1};
	}

	if (cfg.matchArtwork !== false) {
		if (CANVAS_CONFIG.FORCE_SIZE) {
			return {
				fitCanvas: false,
				width: CANVAS_CONFIG.FIXED_WIDTH,
				height: CANVAS_CONFIG.FIXED_HEIGHT,
			};
		}
		const r = Math.max(Number(CANVAS_CONFIG.ARTWORK_RATIO) || 1, 0.01);
		if (CANVAS_CONFIG.ORIENTATION === "vertical") {
			return {fitCanvas: false, width: 1, height: r};
		}
		return {fitCanvas: false, width: r, height: 1};
	}

	return {
		fitCanvas: false,
		width: cfg.width ?? 1,
		height: cfg.height ?? 1,
	};
}

function updateLayoutMetrics(canvasW, canvasH) {
	ARTWORK_ASPECT = canvasW / canvasH;
	ARTWORK_RATIO = canvasH / canvasW; // Mover legacy Y correction
	ARTWORK_CANVAS_WIDTH = canvasW;
	ARTWORK_CANVAS_HEIGHT = canvasH;
	DIM = min(canvasW, canvasH);
	// Every format has the same area, so the pattern and particles keep the scale they
	// have in the original format
	const original = getCanvasDimensions({ratio: null, orientation: CANVAS_CONFIG.ORIENTATION});
	const baseHeight = CANVAS_CONFIG.BASE_WIDTH * (original.width / original.height);
	const defaultSize = min(CANVAS_CONFIG.BASE_WIDTH, baseHeight);
	ORIGINAL_DIM = min(original.width, original.height);
	MULTIPLIER = ORIGINAL_DIM / defaultSize;
}

// Show the whole artwork: the shader panel's framing (saved in this browser) is made for
// the original ratio and would crop the others
function showWholeArtwork() {
	if (shadersEnabled()) shaderEffects.setRenderRatio({fitCanvas: true});
}

// Apply: resize the canvases if the Format controls changed the artwork's shape
function updateCanvasFormat() {
	const {width: canvasW, height: canvasH} = getCanvasDimensions();
	if (canvasW === ARTWORK_CANVAS_WIDTH && canvasH === ARTWORK_CANVAS_HEIGHT) return;
	updateLayoutMetrics(canvasW, canvasH);
	mainCanvas.resizeCanvas(canvasW, canvasH, true);
	resizeCanvas(canvasW, canvasH, true);
	showWholeArtwork();
	fitDisplayToViewport();
}

// ============================================================================
// CANVAS & RENDERING
// ============================================================================

let mainCanvas; // Main graphics buffer for artwork
let shaderCanvas; // WEBGL canvas for shader effects
let pixel_density; // Calculated in setup() after windowWidth/Height are available
let panelLoopId = null;

// ============================================================================
// ANIMATION STATE
// ============================================================================

let features = "";
let movers = [];
let startTime;
let elapsedTime = 0;
let executionTimer = new ExecutionTimer();
let generator; // Animation generator instance

// ============================================================================
// PALETTE SYSTEM
// ============================================================================

let swatchPalette;
let swatchesLoaded = false;
// Hex palettes: permanent ones (palettes/palettes.js) + those made in the panel's
// palette generator, which only exist in this browser (localStorage)
let paletteManager;
const USER_PALETTES_KEY = "ex-lignis:userPalettes";
let selectedPalette; // Will store the randomly selected palette
let baseHSLPalette; // Keep for backward compatibility
let currentPaletteName = ""; // Store the name of the current palette for debug

// ============================================================================
// PARTICLE/MOVER PARAMETERS
// ============================================================================

// Noise and movement parameters
let scl1, scl2, scl3, ang1, ang2;
let rseed, nseed; // Random and noise seeds

// Particle bounds
let xMin, xMax, yMin, yMax;
let isBordered = true;

let drawLoop = null;

async function setup() {
	console.log(features);
	features = $fx.getFeatures();
	startTime = frameCount;
	executionTimer.start(); // Start the timer

	// Reset the random seed to ensure consistency
	$fx.rand.reset();

	// p5.js 2.0 removed preload()
	if (shadersEnabled()) {
		await shaderEffects.preload(window);
	}

	swatchPalette = new SwatchPalette();

	// Load swatch palettes - REQUIRED for this project (no hardcoded fallback)
	try {
		await swatchPalette.loadFromManifest("swatches/manifest.json");
		swatchesLoaded = true;
		setupPaletteManager();
		if (!swatchPalette.isReady()) {
			throw new Error("Swatch palette loaded but not ready");
		}
	} catch (error) {
		console.error("Failed to load swatch palettes:", error);
		swatchesLoaded = false;
		throw error; // Stop execution if swatch palettes can't be loaded
	}

	viewportDim = min(windowWidth, windowHeight);

	// Shared density for p5 / shader canvas / pipeline (!>4–5 can leave dead space on PNG export)
	pixel_density = getPixelDensity();

	// canvas setup — FORCE_SIZE uses FIXED_WIDTH/HEIGHT; otherwise viewport + ARTWORK_RATIO
	const {width: canvasW, height: canvasH} = getCanvasDimensions();
	updateLayoutMetrics(canvasW, canvasH);
	console.log(
		MULTIPLIER,
		`canvas ${Math.round(canvasW)}×${Math.round(canvasH)}` +
			(CANVAS_CONFIG.FORCE_SIZE ? ` (forced ${CANVAS_CONFIG.FIXED_WIDTH}×${CANVAS_CONFIG.FIXED_HEIGHT})` : ` (${CURRENT_PARAMS.orientation} ${CURRENT_PARAMS.ratio ?? CANVAS_CONFIG.ARTWORK_RATIO}:1)`),
	);

	// Create main canvas for the artwork (will also handle debug overlays)
	mainCanvas = createGraphics(canvasW, canvasH);
	mainCanvas.pixelDensity(pixel_density);

	// Try to create shader canvas for the WEBGL renderer (or regular canvas if no shaders)
	if (shadersEnabled()) {
		try {
			shaderCanvas = createCanvas(canvasW, canvasH, WEBGL);
			shaderCanvas.pixelDensity(pixel_density);

			// Restore panel edits from localStorage before setup (wins over CANVAS_CONFIG output)
			let restoredPanel = false;
			if (PERSIST_SHADER_PANEL && typeof shaderEffects.loadPersistedPanelConfig === "function") {
				restoredPanel = shaderEffects.loadPersistedPanelConfig();
				if (restoredPanel) {
					console.log("[sketch] restored shader panel config from localStorage");
				}
			}
			if (!restoredPanel) {
				shaderEffects.setRenderRatio(resolveShaderRender());
				shaderEffects.setAnimationSpeed(CANVAS_CONFIG.SHADER_ANIMATION_SPEED);
			}

			if (CURRENT_PARAMS.ratio || CURRENT_PARAMS.orientation !== CANVAS_CONFIG.ORIENTATION) showWholeArtwork();

			// Initialize shader effects system
			shaderEffects.setup(width, height, mainCanvas, shaderCanvas, pixel_density);
			console.log("Shader effects initialized successfully");
		} catch (error) {
			console.warn("Failed to initialize shader effects:", error);
			console.log("Falling back to sketch without shaders");
			// Fallback: create regular canvas without shaders
			shaderCanvas = null;
			createCanvas(canvasW, canvasH);
			pixelDensity(pixel_density);
			// Shaders are unavailable; continue without them
		}
	} else {
		// No shaders - create regular canvas for display
		createCanvas(canvasW, canvasH);
		pixelDensity(pixel_density);
	}

	// Set color modes and ensure proper color preservation
	mainCanvas.colorMode(HSB, 360, 100, 100, 100);
	colorMode(HSB, 360, 100, 100, 100);

	// Enable color preservation settings for mainCanvas
	mainCanvas.drawingContext.imageSmoothingEnabled = false;
	mainCanvas.drawingContext.globalCompositeOperation = "source-over";

	// Initialize random seeds from fxrand for deterministic behavior
	let mainRandomSeed = fxrand() * 10000;
	let mainNoiseSeed = fxrand() * 10000;
	rseed = fxrand() * 10000;
	nseed = fxrand() * 10000;

	// Lock seeds so Apply keeps the same randomness
	if (window.PARAMS_UI && !window.PARAMS_UI.lockedSeeds) {
		window.PARAMS_UI.lockedSeeds = {
			mainRandomSeed,
			mainNoiseSeed,
			rseed,
			nseed,
		};
	}

	randomSeed(mainRandomSeed);
	noiseSeed(mainNoiseSeed);
	canvasSetup();

	applyRenderSettings();
	INIT(rseed, nseed);
	dispatchSwatchesReady();

	if (CURRENT_PARAMS.showExternalFrame) {
		renderOutsideFrame();
	}

	drawLoop = createSketchDrawLoop({
		getGenerator: () => generator,
		isShadersEnabled: shadersEnabled,
		getShaderCanvas: () => shaderCanvas,
		getMainCanvas: () => mainCanvas,
	});

	startSketchAnimation();

	// Create download button immediately (will only show if not in iframe)
	if (typeof createDownloadButton === "function" && SHOW_DOWNLOAD_UI) {
		createDownloadButton();
	}

	// Publish --art-w / --art-h so style.css can contain-fit the canvas to the viewport.
	// Without this first call the vars only appear after a resize, and the canvas would
	// fall back to a 1:1 ratio until then.
	if (typeof fitDisplayToViewport === "function") {
		fitDisplayToViewport();
	}

	// Sync canvas smoothing class with crisp-pixels state
	if (shadersEnabled() && typeof shaderEffects.setCrispPixels === "function") {
		shaderEffects.setCrispPixels(shaderEffects.getCrispPixels());
	}

	// Start the custom draw loop
	drawLoop.start();

	// Initialize debug overlay after setup is complete
	updateDebugOverlay();

	// Setup UI controls (if present)
	if (typeof setupControls === "function") {
		setupControls({
			showFps: SHOW_FPS_UI,
			showDownload: SHOW_DOWNLOAD_UI,
			checkShaders: shadersEnabled,
		});
	} else {
		setupMobileControls();
	}

	if (ENABLE_DEV_PANELS) {
		setupDevPanels();
	}
	setupPanelExclusivity();
	setupDrawerAccordion();

	// Log available controls and performance settings
	console.log("Controls: Press 'D' to toggle debug bounds (green=padding, red=movement)");
	console.log("Controls: Press 'E' for the shader panel, 'P' for the controls panel, 'N' for a new piece, Esc to close the open panel");
	if (shadersEnabled() && shaderCanvas) {
		console.log(`Shader performance: Frame rate limited to ${shaderEffects.getFrameRate()}fps to match p5.js draw speed`);
		console.log(`Use shaderEffects.setFrameRate(fps) to adjust the frame rate to match your p5.js settings`);
	} else {
		console.log("Running without shader effects");
	}
}

function setupDevPanels() {
	// Embedded (iframe): no shader panel and no panel rAF loop
	if (typeof isInIframe === "function" && isInIframe()) return;
	if (typeof shaderEffectsPanel !== "undefined" && shadersEnabled() && shaderCanvas) {
		shaderEffectsPanel.init(shaderEffects);
	}
	startPanelLoop();
}

// Panels (Controls, Shaders) all open at the same spot on the right, as in
// vj-rig: opening one closes the others. The panels' classes are watched, so
// every way of opening one counts (toggle buttons, key E, code).
function overlayPanels() {
	const list = [];
	const container = document.querySelector(".container");
	if (container) {
		list.push({el: container, visible: () => container.classList.contains("show"), hide: () => closeParamsPanel(container)});
	}
	if (typeof shaderEffectsPanel !== "undefined" && shaderEffectsPanel.el) {
		list.push({el: shaderEffectsPanel.el, visible: () => shaderEffectsPanel.visible, hide: () => shaderEffectsPanel.hide()});
	}
	return list;
}

/** Close the Controls panel and reset its toggle button (state owned by paramsPanel.js). */
function closeParamsPanel(container) {
	container.classList.remove("show");
	const toggle = document.querySelector(".info-toggle");
	if (!toggle) return;
	toggle.classList.remove("is-open");
	toggle.title = "Edit parameters";
	toggle.setAttribute("aria-label", toggle.title);
}

/** Close every panel except the one whose element is `el` (null closes them all). */
function closeOtherPanels(el) {
	for (const p of overlayPanels()) if (p.el !== el && p.visible()) p.hide();
}

// Drawers (shader effects, Controls blocks) work as an accordion: opening one
// closes the others in the same list. "toggle" doesn't bubble, so capture it.
let drawerAccordionBound = false;
function setupDrawerAccordion() {
	if (drawerAccordionBound) return;
	drawerAccordionBound = true;
	document.addEventListener(
		"toggle",
		(e) => {
			const drawer = e.target;
			if (!(drawer instanceof HTMLDetailsElement) || !drawer.open) return;
			if (!drawer.classList.contains("shader-effects-panel__drawer")) return;
			for (const other of drawer.parentElement.querySelectorAll(":scope > details.shader-effects-panel__drawer[open]")) {
				if (other !== drawer) other.open = false;
			}
		},
		true,
	);
}

let panelObserver = null;
function setupPanelExclusivity() {
	if (typeof isInIframe === "function" && isInIframe()) return;
	panelObserver?.disconnect();
	const panels = overlayPanels();
	panelObserver = new MutationObserver((records) => {
		for (const r of records) {
			const panel = overlayPanels().find((p) => p.el === r.target);
			if (panel?.visible()) closeOtherPanels(panel.el);
		}
	});
	for (const p of panels) panelObserver.observe(p.el, {attributes: true, attributeFilter: ["class"]});
}

// Panels run on their own rAF loop so they stay live independently of the
// artwork draw loop (which can stop on completion).
function startPanelLoop() {
	if (panelLoopId !== null) return;
	const tick = () => {
		if (typeof shaderEffectsPanel !== "undefined") shaderEffectsPanel.update();
		panelLoopId = requestAnimationFrame(tick);
	};
	panelLoopId = requestAnimationFrame(tick);
}

function canvasSetup() {
	try {
		mainCanvas?.resetMatrix?.();
	} catch {
		// ignore
	}
	mainCanvas.translate(width / 2, height / 2);
	mainCanvas.scale(CANVAS_CONFIG.SCALE_FACTOR_X, CANVAS_CONFIG.SCALE_FACTOR_Y);
	mainCanvas.translate(-width / 2, -height / 2); // Move back to maintain center
}

// External frame (from retro-futura)
function renderOutsideFrame() {
	mainCanvas.colorMode(HSL, 360, 100, 100, 100);
	let firstParticleColor = baseHSLPalette[baseHSLPalette.length - 1];
	let lastParticleColor = baseHSLPalette[Math.min(2, baseHSLPalette.length - 1)];
	let s_hue = lastParticleColor.h;
	let s_sat = lastParticleColor.s;
	let s_bri = lastParticleColor.l;
	let s_alpha = 1;
	let compHue = lastParticleColor.h;

	mainCanvas.rectMode(CENTER);
	mainCanvas.noFill();
	mainCanvas.colorMode(HSB, 360, 100, 100, 100);
	const baseRectW = mainCanvas.width * (xMax - xMin);
	const baseRectH = mainCanvas.height * (yMax - yMin);
	const rectShrink = baseRectW / 35;
	for (let i = 0; i < 10000; i++) {
		let randShrink = fxrand() * rectShrink;
		let rectW = baseRectW + randShrink;
		let rectH = baseRectH + randShrink;
		mainCanvas.strokeWeight(map(randShrink, 0, rectShrink / 1.5, 2, 0.1, true));
		s_alpha = map(randShrink, rectShrink, rectShrink / 1.25, 100, 100, true);
		s_sat = map(randShrink, rectShrink, 0, 30, 100, true);
		s_bri = map(randShrink, rectShrink / 1.5, -rectShrink / 1.5, 20, 1, true);

		mainCanvas.stroke(s_hue, s_sat, s_bri, s_alpha);
		mainCanvas.rect(mainCanvas.width / 2, mainCanvas.height / 2, rectW, rectH);
	}

	compHue = (firstParticleColor.h + 180) % 360;
	mainCanvas.fill(compHue, 4, 100, 100);
	mainCanvas.noStroke();

	mainCanvas.rect(mainCanvas.width / 2, mainCanvas.height / 2, baseRectW, baseRectH);
}

function applyRenderSettings() {
	maxFrames = ACTIVE_CONFIG.render.maxFrames;
	particleNum = ACTIVE_CONFIG.render.particleNum;
	cycle = computeCycle(maxFrames, particleNum);
}

// Chrome blends the particles batch by batch, and where a batch ends changes the final
// pixels. Reading the canvas ends the batch, like showing it on screen does.
let flushCtx = null;
function flushMainCanvas() {
	if (!flushCtx) {
		const probe = document.createElement("canvas");
		probe.width = probe.height = 1;
		flushCtx = probe.getContext("2d");
	}
	flushCtx.drawImage(mainCanvas.elt, 0, 0, 1, 1, 0, 0, 1, 1);
}

function startSketchAnimation() {
	startMovers();
	if (shadersEnabled()) shaderEffects.setApplyDuringSketch(CURRENT_PARAMS.shadersWhileRendering !== false);
	window.dispatchEvent(new CustomEvent("render:started"));

	// The generator only checks for the end between batches, so it runs slightly past
	// maxFrames. Stop where the original batch size did, whatever BATCHES_PER_FRAME is.
	// (It yields after 1 + n * (cycleLength + 1) particles.)
	const batch = cycle + 1;
	const lastOperation = 1 + Math.ceil((movers.length * maxFrames - 1) / batch) * batch;
	let operations = 0;

	// Create animation generator with configuration
	const animConfig = {
		items: movers,
		maxFrames: maxFrames,
		startTime: startTime,
		cycleLength: batch * BATCHES_PER_FRAME - 1,
		currentFrame: 0, // Add current frame tracking
		renderItem: (mover, currentFrame) => {
			if (++operations > lastOperation) return;
			// Start frame -1 also draws the starting positions (frame 0)
			if (currentFrame > (CURRENT_PARAMS.startFrame ?? 0)) {
				mover.show(mainCanvas);
			}
		},
		moveItem: (mover, currentFrame) => {
			if (operations > lastOperation) return;
			// Simple movement - no complex color calculations needed
			mover.move(currentFrame, maxFrames);
			// End of an original batch in the middle of a screen frame
			if (operations % batch === 1 && operations > 1) flushMainCanvas();
		},
		onComplete: () => {
			executionTimer.stop().logElapsedTime("Sketch completed in");
			if (shadersEnabled() && shaderCanvas) {
				shaderEffects.setParticleAnimationComplete(true);
			}
			$fx.preview();
			document.complete = true;

			window.dispatchEvent(new CustomEvent("render:completed"));

			// Create download button after sketch is complete
			if (typeof createDownloadButton === "function" && SHOW_DOWNLOAD_UI) {
				createDownloadButton();
			}
		},
	};

	// Create and start the animation
	generator = createAnimationGenerator(animConfig);
}

// The swatches are registered too, for the palette generator and name checks only:
// INIT still draws with the PNG colours.
function setupPaletteManager() {
	const PREVIEW_COLORS = 32;
	const swatches = {};
	for (const name of swatchPalette.getSwatchNames()) {
		const colors = swatchPalette.getPalette(name);
		const count = Math.min(colors.length, PREVIEW_COLORS);
		if (count < 2) continue;
		const sampled = Array.from({length: count}, (_, i) => colors[Math.round((i * (colors.length - 1)) / (count - 1))]);
		swatches[name] = {colors: sampled.map(({h, s, l}) => chroma.hsl(h, s / 100, l / 100).hex()), discrete: true};
	}
	paletteManager = initChromaPalettes({palettes: {...swatches, ...window.PROJECT_PALETTES}, storageKey: USER_PALETTES_KEY}).manager;
}

function getLocalPaletteNames() {
	return paletteManager
		.getPaletteNames()
		.filter((name) => paletteManager.getConfig(name).source === "local")
		.sort();
}

function dispatchSwatchesReady() {
	window.dispatchEvent(
		new CustomEvent("swatches:ready", {
			detail: {
				names: [...swatchPalette.getSwatchNames(), ...Object.keys(window.PROJECT_PALETTES ?? {})].sort((a, b) => a.localeCompare(b)),
				localNames: getLocalPaletteNames(),
				selected: CURRENT_PARAMS.paletteName || "",
			},
		}),
	);
}

function INIT(rseed, nseed) {
	movers = [];
	resetMovers();

	// Verify that swatch palettes are available (required for this project)
	if (!swatchesLoaded || !swatchPalette.isReady()) {
		throw new Error("CRITICAL: Swatch palettes are required but not available. Cannot proceed with palette selection.");
	}

	// Reset the random seed to ensure consistent state
	$fx.rand.reset();

	// Store the fxrand value we'll use for selection to ensure consistency
	const paletteSelectionRand = fxrand();

	// Use ONLY swatch palettes - no hardcoded fallback
	const swatchNames = swatchPalette.getSwatchNames();

	if (swatchNames.length === 0) {
		throw new Error("No swatch palettes available for selection");
	}

	// Sort swatch names alphabetically to ensure consistent order
	// across different environments regardless of loading timing
	const sortedSwatchNames = [...swatchNames].sort();

	// Select directly from sorted swatch palettes, unless the panel forces one.
	// Hex palettes are never picked at random, so adding one leaves every hash unchanged.
	const forcedPaletteName = CURRENT_PARAMS.paletteName;
	if (forcedPaletteName && !sortedSwatchNames.includes(forcedPaletteName) && paletteManager.getConfig(forcedPaletteName)) {
		selectedPalette = -1;
		currentPaletteName = forcedPaletteName;
		baseHSLPalette = paletteManager.getPalette(forcedPaletteName);
	} else {
		if (forcedPaletteName && sortedSwatchNames.includes(forcedPaletteName)) {
			selectedPalette = sortedSwatchNames.indexOf(forcedPaletteName);
		} else {
			selectedPalette = Math.floor(paletteSelectionRand * sortedSwatchNames.length);
		}
		currentPaletteName = sortedSwatchNames[selectedPalette];
		baseHSLPalette = swatchPalette.getPalette(currentPaletteName);
	}

	if (!baseHSLPalette || baseHSLPalette.length === 0) {
		throw new Error(`Selected swatch palette '${currentPaletteName}' is empty or invalid`);
	}

	if (CURRENT_PARAMS.paletteDirection === "reversed") {
		baseHSLPalette = [...baseHSLPalette].reverse();
	}

	const cfg = ACTIVE_CONFIG;
	console.log(`[config] ${configLabel(cfg.id)} (${cfg.commit}) · palette ${currentPaletteName}`);

	CONFIG_MULTIPLIER = cfg.render.sizeRef ? ((min(width, height) / DIM) * ORIGINAL_DIM) / cfg.render.sizeRef : MULTIPLIER;

	// Scale noise values based on MULTIPLIER
	scl1 = cfg.noise.scl[0] / CONFIG_MULTIPLIER;
	scl2 = cfg.noise.scl[1] / CONFIG_MULTIPLIER;
	scl3 = cfg.noise.scl[2] / CONFIG_MULTIPLIER;

	let [sclOffset1, sclOffset2, sclOffset3] = cfg.noise.sclOffset;

	let amplitudeScale = cfg.flow.scaleAmplitude ? CONFIG_MULTIPLIER : 1;
	let amplitude1 = cfg.flow.a1 * amplitudeScale;
	let amplitude2 = cfg.flow.a2 * amplitudeScale;

	const {x: padX, y: padY} = getArtworkPaddingNorm(width, height);
	xMin = padX;
	xMax = 1 - padX;
	yMin = padY;
	yMax = 1 - padY;

	// Scale number of particles based on canvas size
	let baseParticleCount = particleNum;
	let scaledParticleCount = baseParticleCount;

	for (let i = 0; i < scaledParticleCount; i++) {
		let x = random(xMin, xMax) * width;
		let y = random(yMin, yMax) * height;

		// Use the swatch palette directly - no variations needed
		movers.push(new Mover(x, y, scl1, scl2, scl3, sclOffset1, sclOffset2, sclOffset3, amplitude1, amplitude2, xMin, xMax, yMin, yMax, isBordered, rseed, nseed, baseHSLPalette));
	}

	// Reversed palette: RGB inverse of the warm off-white (≈ #FFF8F2 → #00070D)
	let bgCol = CURRENT_PARAMS.paletteDirection === "reversed" ? color(205, 100, 5) : color(25, 5, 100);
	mainCanvas.background(bgCol);

	//initGrid(50);
}

//! CUSTOM UTILITIES FUNCTIONS ==========================================

// Helper function to check if shaders are enabled and available
function shadersEnabled() {
	return ENABLE_SHADERS && typeof shaderEffects !== "undefined";
}

// ============================================================================
// UI APPLY HOOK
// ============================================================================

window.applyGenerativeSettings = async function applyGenerativeSettings(settings) {
	if (!settings) return;

	const locked = window.PARAMS_UI?.lockedSeeds;
	if (!locked) return;

	if (window.PARAMS_UI?.current) {
		window.PARAMS_UI.current = {...window.PARAMS_UI.current, ...settings};
	}
	if (typeof window.resolveParams === "function") window.resolveParams();

	applyRenderSettings();

	updateCanvasFormat();
	pixel_density = getPixelDensity();
	try {
		pixelDensity(pixel_density);
		mainCanvas?.pixelDensity(pixel_density);
		if (shaderCanvas?.pixelDensity) shaderCanvas.pixelDensity(pixel_density);
		if (typeof shaderEffects?.setPixelDensity === "function") {
			shaderEffects.setPixelDensity(pixel_density);
		}
	} catch {
		// ignore
	}

	randomSeed(locked.mainRandomSeed);
	noiseSeed(locked.mainNoiseSeed);
	rseed = locked.rseed;
	nseed = locked.nseed;

	drawLoop?.stop();

	document.complete = false;
	executionTimer.start();
	if (shadersEnabled() && shaderCanvas) {
		shaderEffects.setParticleAnimationComplete(false);
	}
	mainCanvas?.clear();
	canvasSetup();
	flushGraphicsStyleCache(mainCanvas);
	mainCanvas.colorMode(HSB, 360, 100, 100, 100);

	INIT(rseed, nseed);
	updateDebugOverlay();

	if (CURRENT_PARAMS.showExternalFrame) {
		renderOutsideFrame();
	}

	startSketchAnimation();
	drawLoop?.start();
};

// Setup mobile touch controls
function setupMobileControls() {
	// Hide entire controls container if in iframe
	const controlsContainer = document.getElementById("controls");
	if (controlsContainer && typeof isInIframe === "function" && isInIframe()) {
		controlsContainer.style.display = "none";
		return;
	}

	const toggleFpsButton = document.getElementById("toggle-fps");
	if (toggleFpsButton) {
		toggleFpsButton.addEventListener("click", function () {
			if (shadersEnabled()) {
				shaderEffects.toggleFPS();
				// Update button visual state
				if (shaderEffects.showFPS) {
					toggleFpsButton.classList.add("active");
					toggleFpsButton.textContent = "FPS: ON";
				} else {
					toggleFpsButton.classList.remove("active");
					toggleFpsButton.textContent = "FPS: OFF";
				}
				console.log("FPS counter toggled: ", shaderEffects.showFPS);
			}
		});

		// Set initial button state
		if (shadersEnabled()) {
			if (shaderEffects.showFPS) {
				toggleFpsButton.classList.add("active");
				toggleFpsButton.textContent = "FPS: ON";
			} else {
				toggleFpsButton.textContent = "FPS: OFF";
			}
		}
	}
}
// Key controls for debugging and performance monitoring
function keyPressed() {
	// Embedded (iframe): viewer only, no debug / panel / FPS shortcuts
	if (typeof isInIframe === "function" && isInIframe()) return;

	// Don't hijack keys while typing in panel inputs
	const tag = document.activeElement?.tagName;
	if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable) {
		return;
	}

	if (key === "Escape") {
		closeOtherPanels(null);
		return;
	}

	if (key === "P" || key === "p") {
		document.querySelector(".info-toggle.show")?.click();
	}

	if (key === "N" || key === "n") {
		document.querySelector(".generate-toggle.show")?.click();
	}

	if (key === "D" || key === "d") {
		debugBounds = !debugBounds;
		console.log("Debug bounds toggled: ", debugBounds);
		updateDebugOverlay();
	}

	if (key === "E" || key === "e") {
		if (typeof shaderEffectsPanel !== "undefined") shaderEffectsPanel.toggle();
	}

	if (key === "F" || key === "f") {
		// Don't allow FPS toggle if in iframe or UI disabled
		if (!SHOW_FPS_UI) return;
		if (typeof isInIframe === "function" && isInIframe()) {
			return;
		}
		if (shadersEnabled()) {
			shaderEffects.toggleFPS();
			console.log("FPS counter toggled: ", shaderEffects.showFPS);
		}
	}

	if (key === "G" || key === "g") {
		if (shadersEnabled() && shaderEffects.effectsConfig.symmetry) {
			const currentDebug = shaderEffects.effectsConfig.symmetry.debug;
			const newDebug = currentDebug > 0.5 ? 0.0 : 1.0;
			shaderEffects.updateEffectParam("symmetry", "debug", newDebug);
			console.log("Symmetry debug toggled: ", newDebug > 0.5);
		}
	}

	if (key === "C" || key === "c") {
		//toggle controls
		const controls = document.getElementById("controls");
		controls.classList.toggle("hide");
	}
}

// CSS overlay debug bounds functions
function updateDebugOverlay() {
	const debugOverlay = document.getElementById("debug-bounds");
	const basePadding = document.getElementById("debug-base-padding");
	const moverBounds = document.getElementById("debug-mover-bounds");

	if (!debugBounds) {
		debugOverlay.classList.remove("visible");
		return;
	}

	debugOverlay.classList.add("visible");

	// Get canvas position and dimensions
	const canvas = document.querySelector("canvas");
	if (!canvas) return;

	const canvasRect = canvas.getBoundingClientRect();
	const canvasWidth = canvasRect.width;
	const canvasHeight = canvasRect.height;

	// Position the debug overlay to match the canvas
	debugOverlay.style.left = canvasRect.left + "px";
	debugOverlay.style.top = canvasRect.top + "px";
	debugOverlay.style.width = canvasWidth + "px";
	debugOverlay.style.height = canvasHeight + "px";

	// Equal absolute padding on all sides (fraction of the shorter canvas edge)
	const {x: padX, y: padY} = getArtworkPaddingNorm(canvasWidth, canvasHeight);
	const basePaddingLeft = padX * canvasWidth;
	const basePaddingTop = padY * canvasHeight;
	const basePaddingWidth = canvasWidth * (1 - padX * 2);
	const basePaddingHeight = canvasHeight * (1 - padY * 2);

	basePadding.style.left = basePaddingLeft + "px";
	basePadding.style.top = basePaddingTop + "px";
	basePadding.style.width = basePaddingWidth + "px";
	basePadding.style.height = basePaddingHeight + "px";

	// Mover bounds (if movers exist) - read actual values from mover instance
	if (movers.length > 0) {
		const m = movers[0];
		// Use the actual wrapPadding values from the mover instance
		// Convert from normalized coordinates (0-1) to pixel coordinates
		const moverLeft = m.minBoundX;
		const moverTop = m.minBoundY;
		const moverWidth = m.maxBoundX - m.minBoundX;
		const moverHeight = m.maxBoundY - m.minBoundY;

		moverBounds.style.left = moverLeft + "px";
		moverBounds.style.top = moverTop + "px";
		moverBounds.style.width = moverWidth + "px";
		moverBounds.style.height = moverHeight + "px";
	}
}
