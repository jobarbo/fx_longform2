// Piecewise speed → value knots [speed, output]. Linear within each segment, not one global map().
// Y-values are tuned for FELT_REFERENCE_PARTICLE_SIZE; scaled at runtime by CURRENT_PARAMS.particleSize.
const FELT_REFERENCE_PARTICLE_SIZE = CURRENT_PARAMS.particleSize ?? 0.75 * MULTIPLIER;

const FELT_SKIPPER_KNOTS = [
	[0, 1.5],
	[0.0005, 1.5],
	[0.0015, 0.0],
	[0.005, 1.15],
	[0.015, 0.0],
];
const FELT_SIZE_KNOTS = [
	[0, FELT_REFERENCE_PARTICLE_SIZE * 0.12],
	[0.00005, FELT_REFERENCE_PARTICLE_SIZE * 0.12],
	[0.000055, FELT_REFERENCE_PARTICLE_SIZE * 0.4],
	[0.00006, FELT_REFERENCE_PARTICLE_SIZE * 0.16],
	[0.0005, FELT_REFERENCE_PARTICLE_SIZE * 0.15],
	[0.0015, FELT_REFERENCE_PARTICLE_SIZE * 0.4],
	[0.005, FELT_REFERENCE_PARTICLE_SIZE * 0.3],
	[0.015, FELT_REFERENCE_PARTICLE_SIZE * 0.4],
	[0.0151, FELT_REFERENCE_PARTICLE_SIZE],
];
const FELT_JITTER_KNOTS = [
	[0, 0.5],
	[0.0015, 0.5],
	[0.005, 1.0],
	[0.015, 0.0],
];

function feltParticleScale() {
	return (CURRENT_PARAMS.particleSize ?? FELT_REFERENCE_PARTICLE_SIZE) / FELT_REFERENCE_PARTICLE_SIZE;
}

function mapPiecewise(value, knots, yScale = 1) {
	const last = knots.length - 1;
	const v = Math.max(Math.min(value, knots[last][0]), knots[0][0]);
	for (let i = 0; i < last; i++) {
		const a = knots[i];
		const b = knots[i + 1];
		if (v <= b[0]) return fMap(v, a[0], b[0], a[1], b[1], true) * yScale;
	}
	return knots[last][1] * yScale;
}

// ============================================================================
// FAST PRIMITIVES
// ============================================================================
// Same results as the p5 globals / utils.js, bit for bit, without the p5 wrappers.

const mSin = Math.sin;
const mCos = Math.cos;
const mFloor = Math.floor;
const mAbs = Math.abs;

function fMap(v, a, b, c, d, clampIt) {
	const r = ((v - a) / (b - a)) * (d - c) + c;
	if (!clampIt) return r;
	return c < d ? Math.max(Math.min(r, d), c) : Math.max(Math.min(r, c), d);
}

// p5.fract() reads the decimals off String(n), so n - floor(n) is not bit-identical
// above 1: keep the string there, skip it below 1 (same result).
function fFract(v) {
	if (v >= 0 && v < 1) return v;
	if (!(v >= 1 && v < 1e21)) return p5.instance.fract(v);
	const str = String(v);
	const dot = str.indexOf(".");
	return dot < 0 ? 0 : +str.slice(dot);
}

// fFract(v) < 0.5 without the string, unless v is close enough to .5 for it to matter
function fractBelowHalf(v) {
	const f = v - mFloor(v);
	return mAbs(f - 0.5) > 1e-9 && v < 1e6 ? f < 0.5 : fFract(v) < 0.5;
}

// p5's random() (same LCG), state taken over from p5 by startMovers()
let rngState = 0;
function fRandom(lo, hi) {
	rngState = (Math.imul(1664525, rngState) + 1013904223) >>> 0;
	const i = rngState / 4294967296;
	return lo > hi ? i * (lo - hi) + hi : i * (hi - lo) + lo;
}

// Noise tables from utils.js
const NSEED_L = NSEED;
const NC = Float64Array.from(nc);
const NS = Float64Array.from(ns);
const NOX = Float64Array.from(nox);
const NOY = Float64Array.from(noy);

// ri / n2 / oct / ZZ of utils.js
function fRi(i, j, k) {
	i = Math.imul((((i & 1023) << 20) | ((j & 1023) << 10) | ((i ^ j ^ k) & 1023)) ^ NSEED_L, 0x9e3779b1);
	i <<= 3 + (i >>> 29);
	return (i >>> 1) / 2147483648 - 0.5;
}

function fN2(x, y, s, i) {
	const c = NC[i] * s, n = NS[i] * s;
	const px = x - noiseCanvasWidth / 2, py = y - noiseCanvasHeight * 2;
	x = px * c + py * n + NOX[i];
	y = py * c - px * n + NOY[i];
	const xi = mFloor(x), yi = mFloor(y);
	x -= xi;
	y -= yi;
	x *= x * (3 - 2 * x);
	y *= y * (3 - 2 * y);
	return fRi(xi, yi, i) * (1 - x) * (1 - y) + fRi(xi, yi + 1, i) * (1 - x) * y + fRi(xi + 1, yi, i) * x * (1 - y) + fRi(xi + 1, yi + 1, i) * x * y;
}

function fOct(x, y, s, i, octaves) {
	let result = 0, sm = 1;
	i *= octaves;
	for (let j = 0; j < octaves; j++) {
		result += fN2(x, y, s * sm, i + j) / sm;
		sm *= 2;
	}
	return result;
}

function fZZ(x, m, b, r) {
	if (x < 0) return x;
	b *= r * 4;
	if (x > b) return x - b;
	x /= r;
	const sign = fractBelowHalf(x / 4) ? r : -r;
	x = mAbs(fFract(x / 2) - 0.5);
	if (x > m) return sign * (1 - x * 2);
	const q = x / m;
	return sign * (1 - (x * q * q * (2 - q) + m));
}

// ============================================================================
// SHARED STATE
// ============================================================================

let lastColor = null; // colour currently set as fillStyle by Mover.show()
let field = null; // constants shared by every mover of a render

// Call once the movers exist, before the first move() / show()
function startMovers() {
	rngState = p5.instance._lcg_random_state >>> 0;
	lastColor = null;
	field = movers.length > 0 ? createField(movers[0]) : null;
}

// Everything superCurve() / move() need that does not depend on the particle's position.
// CURRENT_PARAMS is read here, once per render.
function createField(m) {
	const scale1 = m.scl1;
	const scale2 = m.scl2;
	const scale3 = m.scl3;
	const scaleOffset1 = m.sclOffset1;
	const scaleOffset2 = m.sclOffset2;
	const scaleOffset3 = m.sclOffset3;
	const a1 = m.amplitude1;
	const a2 = m.amplitude2;
	const s1o1 = scale1 * scaleOffset1;
	const s2o2 = scale2 * scaleOffset2;
	const s3o3 = scale3 * scaleOffset3;
	const feltScale = feltParticleScale();

	return {
		width,
		height,
		multiplier: MULTIPLIER,
		feltScale,
		zzLineSize: FELT_REFERENCE_PARTICLE_SIZE * feltScale * MULTIPLIER,
		rseed: m.rseed,
		cx: width / 2,
		cy: height / 2,
		sinIn: m._rotSin,
		cosIn: m._rotCos,
		octave: CURRENT_PARAMS.octave ?? 1,
		noiseScale1: CURRENT_PARAMS.noiseScale1 ?? 2,
		noiseScale2: CURRENT_PARAMS.noiseScale2 ?? 1,
		noiseScale3: CURRENT_PARAMS.noiseScale3 ?? 2,
		noiseScale4: CURRENT_PARAMS.noiseScale4 ?? 3,
		scale1,
		scale2,
		scale3,
		s1o1,
		s2o2,
		s3o3,
		scale1_13: scale1 * 1.3,
		scale2_13: scale2 * 1.3,
		scale1_05: scale1 * 0.5,
		scale2_05: scale2 * 0.5,
		scale1_08: scale1 * 0.8,
		scale2_08: scale2 * 0.8,
		a1,
		a2,
		a1_06: a1 * 10.6,
		a2_06: a2 * 10.6,
		a1_04: a1 * 10.4,
		a2_04: a2 * 10.4,
		a1_03: a1 * 10.3,
		a2_03: a2 * CURRENT_PARAMS.swirlFactor,
		xMinW: m.xMin * width,
		xMaxW: m.xMax * width,
		yMinH: m.yMin * height,
		yMaxH: m.yMax * height,
		zigzagH: CURRENT_PARAMS.horizontalZigzagStrength,
		zigzagV: CURRENT_PARAMS.verticalZigzagStrength,
		// Pattern intensity controls (UI-driven). Lower numeric value = stronger intensity.
		hPattern: CURRENT_PARAMS.horizontalPatternIntensity ?? 10, // "normal"
		vPattern: CURRENT_PARAMS.verticalPatternIntensity ?? 10, // "normal"
		// User-controlled thresholds for when to use inner vs outer flow
		innerThreshold: CURRENT_PARAMS.innerFlowThreshold ?? 0,
		outerThreshold: CURRENT_PARAMS.outerFlowThreshold ?? 0,
	};
}

class Mover {
	constructor(x, y, scl1, scl2, scl3, sclOffset1, sclOffset2, sclOffset3, amplitude1, amplitude2, xMin, xMax, yMin, yMax, isBordered, rseed, nseed, preCalculatedPalette) {
		this.x = x;
		this.initX = x;
		this.y = y;
		this.initY = y;
		this.palette = preCalculatedPalette;
		this.colorIndex = this.palette.length - 1;
		this.colorDirection = -1; // 1 for forward, -1 for backward
		this.initAlpha = 100; // Set opacity
		this.a = this.initAlpha;
		this.currentColor = this.palette[this.colorIndex];
		this.s = (CURRENT_PARAMS.particleSize ?? 0.75) * MULTIPLIER;
		this.scl1 = scl1;
		this.scl2 = scl2;
		this.scl3 = scl3;
		this.sclOffset1 = sclOffset1;
		this.sclOffset2 = sclOffset2;
		this.sclOffset3 = sclOffset3;
		this.amplitude1 = amplitude1;
		this.amplitude2 = amplitude2;
		this.rseed = rseed;
		this.nseed = nseed;
		// Base randomization dividers are driven by UI speeds (horizontal/vertical)
		this.xRandDivider = CURRENT_PARAMS.horizontalSpeed ?? 0.046;
		this.yRandDivider = CURRENT_PARAMS.verticalSpeed ?? 0.046;
		this.xRandSkipper = 0;
		this.yRandSkipper = 0;
		this.xRandSkipperOffset = 0.0;
		this.yRandSkipperOffset = 0.0;
		this.xMin = xMin;
		this.xMax = xMax;
		this.yMin = yMin;
		this.yMax = yMax;
		this.isBordered = isBordered;
		this.hasBeenOutside = false;

		// Start from the last color (inverted progression)
		this.colorIndex = this.palette.length - 1;

		// Pre-calculate padding values - use global constant if available
		const wrapPaddingFactor = typeof WRAP_PADDING_FACTOR !== "undefined" ? WRAP_PADDING_FACTOR : 0.1;
		this.wrapPaddingX = (min(width, height) * wrapPaddingFactor) / width;
		this.wrapPaddingY = ((min(width, height) * wrapPaddingFactor) / height) * ARTWORK_ASPECT;
		this.reentryOffsetX = (min(width, height) * 0.001) / width;
		this.reentryOffsetY = (min(width, height) * 0.001) / height;
		this.wrapPaddingMultiplier = 0.8; //! or 0.5

		// Pre-calculate bounds
		this.minBoundX = (this.xMin - this.wrapPaddingX) * width;
		this.maxBoundX = (this.xMax + this.wrapPaddingX) * width;
		this.minBoundY = (this.yMin - this.wrapPaddingY) * height;
		this.maxBoundY = (this.yMax + this.wrapPaddingY) * height;

		// Precompute rotation sin/cos once (rseed/nseed are constant for this mover)
		const inputRot = (rseed * 0.000137 + nseed * 0.000024) % TAU;
		this._rotSin = Math.sin(inputRot);
		this._rotCos = Math.cos(inputRot);
	}

	show(canvas = null) {
		// Alpha 0 draws nothing
		if (this.a === 0) return;
		const drawingCtx = canvas ? canvas.drawingContext : drawingContext;
		// The colour only changes once per pass: skip the string + CSS parsing otherwise
		if (this.currentColor !== lastColor) {
			lastColor = this.currentColor;
			drawingCtx.fillStyle = `hsla(${lastColor.h}, ${lastColor.s}%, ${lastColor.l}%, ${this.a}%)`;
		}
		drawingCtx.fillRect(this.x, this.y, this.s, this.s);
	}

	move(frameCount, maxFrames) {
		const p = superCurve(this.x, this.y, field);

		this._applyFieldDisplacement(p);
		this._updateColor(frameCount, maxFrames);
		this._handleBounds();
		this.a = this.isOutside() ? 0 : this.initAlpha;
	}

	_applyFieldDisplacement(p) {
		const speed = mAbs(p.x + p.y);
		const speedX = mAbs(p.x);
		const speedY = mAbs(p.y);

		// Multi-stage felt → soft → transition → flow (piecewise, not one linear map)
		const {feltScale, multiplier} = field;
		this.xRandSkipperOffset = mapPiecewise(speedX, FELT_SKIPPER_KNOTS, feltScale);
		this.yRandSkipperOffset = mapPiecewise(speedY, FELT_SKIPPER_KNOTS, feltScale);
		// ZZ line patterns stay at reference size; felt/slow paths keep the speed curve.
		this.s = p.zzLine ? field.zzLineSize : mapPiecewise(speed, FELT_SIZE_KNOTS, feltScale) * multiplier;

		const jitterStrength = mapPiecewise(speed, FELT_JITTER_KNOTS);
		if (jitterStrength > 0) {
			this.xRandSkipper = fRandom(-this.xRandSkipperOffset, this.xRandSkipperOffset) * multiplier * jitterStrength;
			this.yRandSkipper = fRandom(-this.yRandSkipperOffset, this.yRandSkipperOffset) * multiplier * jitterStrength;
		} else {
			this.xRandSkipper = 0;
			this.yRandSkipper = 0;
		}

		this.x += (p.x * multiplier) / this.xRandDivider + this.xRandSkipper;
		this.y += (p.y * multiplier) / this.yRandDivider + this.yRandSkipper;
	}

	_updateColor(frameCount, maxFrames) {
		const maxColorIndex = this.palette.length - 1;
		const mappedFrame = fMap(frameCount, 0, maxFrames / 1.25, maxColorIndex, 0, true);
		this.colorIndex = Math.floor(mappedFrame);
		this.currentColor = this.palette[this.colorIndex];
	}

	_handleBounds() {
		if (this.isBordered) {
			if (this.isOutside()) {
				this.hasBeenOutside = true;
			}
			if (this.x < this.minBoundX) {
				this.x = (this.xMax + this.wrapPaddingX * this.wrapPaddingMultiplier - fRandom(0, this.reentryOffsetX)) * field.width;
			} else if (this.x > this.maxBoundX) {
				this.x = (this.xMin - this.wrapPaddingX * this.wrapPaddingMultiplier + fRandom(0, this.reentryOffsetX)) * field.width;
			}

			if (this.y < this.minBoundY) {
				this.y = (this.yMax + this.wrapPaddingY * this.wrapPaddingMultiplier - fRandom(0, this.reentryOffsetY)) * field.height;
			} else if (this.y > this.maxBoundY) {
				this.y = (this.yMin - this.wrapPaddingY * this.wrapPaddingMultiplier + fRandom(0, this.reentryOffsetY)) * field.height;
			}
		} else if (this.isOutside()) {
			this.x = this.initX;
			this.y = this.initY;
		}
	}

	isOutside() {
		return this.x < this.minBoundX || this.x > this.maxBoundX || this.y < this.minBoundY || this.y > this.maxBoundY;
	}
}

// Reused by superCurve() instead of allocating a vector per call
const FLOW = {x: 0, y: 0, zzLine: false};

function superCurve(x, y, f) {
	// Constants computed once per render, see createField()
	const {rseed, octave, cx, cy, sinIn, cosIn, scale1, scale2, scale3, s1o1, s2o2, s3o3, a1, a2} = f;
	let nx = x,
		ny = y,
		dx,
		dy;

	// Rotate inputs by a stable seed-based angle around composition center to avoid persistent 45° bias
	const rx = nx - cx;
	const ry = ny - cy;
	nx = cosIn * rx - sinIn * ry + cx;
	ny = sinIn * rx + cosIn * ry + cy;

	// Enhanced multi-layer octave calculations with cross-coupling and varied scales
	// Layer 1: Primary flow with cross-coupling
	dx = fOct(nx, ny, scale1, 0, octave);
	dy = fOct(ny, nx, scale2, 2, octave); // Swapped coordinates for cross-coupling
	nx += dx * a1;
	ny += dy * a2;

	// Layer 2: Secondary flow with different scales and offsets
	const mx1 = nx * 0.7 + ny * 0.3,
		my1 = ny * 0.7 + nx * 0.3;
	dx = fOct(mx1, my1, f.scale1_13, 4, octave);
	dy = fOct(my1, mx1, f.scale2_13, 5, octave);
	nx += dx * f.a1_06;
	ny += dy * f.a2_06;

	// Layer 3: Fine detail layer with cross-coupling
	dx = fOct(nx, ny, f.scale1_05, 6, octave);
	dy = fOct(ny, nx, f.scale2_05, 7, octave);
	nx += dx * f.a1_04;
	ny += dy * f.a2_04;

	// Layer 4: Rotational component using mixed coordinates
	const rotAngle = fOct(nx * 0.5, ny * 0.5, scale3, 8, octave) * Math.PI,
		crot = mCos(rotAngle),
		srot = mSin(rotAngle),
		rotX = crot * nx - srot * ny,
		rotY = srot * nx + crot * ny;
	dx = fOct(rotX, rotY, f.scale1_08, 9, octave);
	dy = fOct(rotY, rotX, f.scale2_08, 10, octave);
	nx += dx * f.a1_03;
	ny += dy * f.a2_03;

	// Enhanced sine/cosine with cross-coupling and mixed scales
	const un = mSin(nx * s1o1 + ny * (s2o2 * 0.5) + rseed) + mCos(nx * s2o2 + ny * (s1o1 * 0.5) + rseed) - mSin(nx * s3o3 + ny * (s1o1 * 0.3) + rseed) + fOct(ny * s1o1, nx * s2o2, 0.5, 11, octave) * 0.5;

	const vn = mCos(ny * s1o1 + nx * (s2o2 * 0.5) + rseed) + mSin(ny * s2o2 + nx * (s1o1 * 0.5) + rseed) - mCos(ny * s3o3 + nx * (s1o1 * 0.3) + rseed) + fOct(nx * s2o2, ny * s1o1, 0.5, 11, octave) * 0.5;

	//! sine x cos x oct
	/*
	let time = millis() * 0.000000001; // Introduce a time variable for dynamic movement
	let un =
		sin(y * scl1 * scaleOffset1 + time) +
		cos(y * scl2 * scaleOffset2 + time) +
		sin(y * scl2 * 1.05 + time) +
		oct(ny * scl1 * scaleOffset1 + time, nx * scl2 * scaleOffset2 + time, x_sine_scale, 2, octave);
	let vn =
		sin(x * scl1 * scaleOffset1 + time) +
		cos(x * scl2 * scaleOffset2 + time) -
		sin(x * scl2 * 1.05 + time) +
		oct(nx * scl2 * scaleOffset2 + time, ny * scl1 * scaleOffset1 + time, y_sine_scale, 3, octave);
	*/
	//! noise x SineCos
	/* un = noise(sin(nx * (scale1 * scaleOffset1) + rseed)) + noise(cos(nx * (scale2 * scaleOffset2) + rseed)) - noise(sin(nx * (scale3 * scaleOffset3) + rseed));
	vn = noise(cos(ny * (scale1 * scaleOffset1) + rseed)) + noise(sin(ny * (scale2 * scaleOffset2) + rseed)) - noise(cos(ny * (scale3 * scaleOffset3) + rseed)); */

	//! center focused introverted
	/* let maxU = map(ny, xMin * width, xMax * width, 3, -3, true);
	let maxV = map(nx, yMin * height, yMax * height, 3, -3, true);
	let minU = map(ny, xMin * width, xMax * width, -3, 3, true);
	let minV = map(nx, yMin * height, yMax * height, -3, 3, true); */

	//! center focused extroverted
	/* 	let maxU = map(nx, xMin * width, xMax * width, 3, -3, true);
	let maxV = map(ny, yMin * height, yMax * height, 3, -3, true);
	let minU = map(nx, xMin * width, xMax * width, -3, 3, true);
	let minV = map(ny, yMin * height, yMax * height, -3, 3, true); */

	//! Enhanced pNoise x SineCos with cross-coupling and varied noise indices
	const mapIn = -0.000000025,
		mapOut = 0.000000025;
	let maxU = fMap(fOct(ny * s1o1 + nx * (s2o2 * 1.3) + rseed, ny * s2o2 + nx * (s1o1 * 1.3) + rseed, f.noiseScale1, 13, octave), mapIn, mapOut, -1, 1, true);
	let maxV = fMap(fOct(nx * s2o2 + ny * (s1o1 * 1.3) + rseed, nx * s1o1 + ny * (s2o2 * 1.3) + rseed, f.noiseScale2, 14, octave), mapIn, mapOut, -1, 1, true);
	let minU = fMap(fOct(ny * s3o3 + nx * (s1o1 * 1.4) + rseed, ny * s1o1 + nx * (s3o3 * 1.4) + rseed, f.noiseScale3, 15, octave), mapIn, mapOut, -1, 1, true);
	let minV = fMap(fOct(nx * s1o1 + ny * (s3o3 * 1.4) + rseed, nx * s3o3 + ny * (s1o1 * 1.4) + rseed, f.noiseScale4, 16, octave), mapIn, mapOut, -1, 1, true);
	//! Wobbly noise square and stuff
	/* 	let maxU = map(noise(ny * (scale1 * scaleOffset1) + nseed), 0, 1, 0, 3, true);
	let maxV = map(noise(nx * (scale2 * scaleOffset2) + nseed), 0, 1, 0, 3, true);
	let minU = map(noise(ny * (scale2 * scaleOffset3) + nseed), 0, 1, -3, 0, true);
	let minV = map(noise(nx * (scale3 * scaleOffset1) + nseed), 0, 1, -3, 0, true); */

	//! Crayon mode
	/* 	let maxU = random(0.001, 4);
	let maxV = random(0.001, 4);
	let minU = random(-4, -0.001);
	let minV = random(-4, -0.001); */

	//! Standard Mode
	/* 	let maxU = 1;
	let maxV = 1;
	let minU = -1;
	let minV = -1; */

	//! Enhanced introverted with cross-coupling and dynamic range variation
	//* Mix both nx/ny and ny/nx for more complex mapping
	let nxRangeMin = fMap(nx, f.xMinW, f.xMaxW, -1.5, -0.001);
	let nxRangeMax = fMap(nx, f.xMinW, f.xMaxW, 0.001, 1.5);
	let nyRangeMin = fMap(ny, f.yMinH, f.yMaxH, -1.5, -0.001);
	let nyRangeMax = fMap(ny, f.yMinH, f.yMaxH, 0.001, 1.5);

	// Cross-couple the mapping ranges for more intricate movement
	//! really interesting to change the multipliers here
	let uRangeMin = nxRangeMin * 10.7 + nyRangeMin * 100.3;
	let uRangeMax = nxRangeMax * 10.7 + nyRangeMax * 100.3;
	let vRangeMin = nyRangeMin * 10.7 + nxRangeMin * 100.3;
	let vRangeMax = nyRangeMax * 10.7 + nxRangeMax * 100.3;

	// Mix vn and un with cross-coupling
	let u = fMap(vn * 0.7 + un * 0.3, uRangeMin, uRangeMax, minU, maxU, true);
	let v = fMap(un * 0.7 + vn * 0.3, vRangeMin, vRangeMax, minV, maxV, true);

	//! Extroverted
	/* 	let u = map(vn, map(ny, xMin * width, xMax * width, -5.4, -0.0001), map(ny, xMin * width, xMax * width, 0.0001, 5.4), minU, maxU, true);
	let v = map(un, map(nx, yMin * height, yMax * height, -5.4, -0.0001), map(nx, yMin * height, yMax * height, 0.0001, 5.4), minV, maxV, true); */

	//! Equilibrium
	/* 	let u = map(vn, -0.000000000000000001, 0.000000000000000001, minU, maxU, true);
	let v = map(un, -0.000000000000000001, 0.000000000000000001, minV, maxV, true); */
	// Apply ZZ with enhanced symmetry - transform both positive and negative values
	// Add subtle asymmetry to break directional bias

	//! really interesting to change the multipliers at the end here
	const zzU = fZZ(mAbs(u), 35, 300, f.zigzagH),
		zzV = fZZ(mAbs(v), 35, 300, f.zigzagV);

	//! to test the effect of the multipliers with zzPos and zzNeg
	/* 	let zzuMult = map(zzU, -1, 1, 0.000001, 1, true);
	let zzvMult = map(zzV, -1, 1, 0.000001, 1, true); */

	let zzuPos = fMap(zzU, -f.hPattern, f.hPattern, minU, maxU, true) * 0.0001;
	let zzvPos = fMap(zzV, -f.vPattern, f.vPattern, minV, maxV, true) * 0.001;
	let zzuNeg = fMap(zzU, -f.hPattern, f.hPattern, minU, maxU, true) * 1; // Slight asymmetry retained via base values
	let zzvNeg = fMap(zzV, -f.vPattern, f.vPattern, minV, maxV, true) * 1;

	// Apply transformation preserving sign but with variation for both directions.
	// Neg path = full-strength ZZ (visible line patterns); pos path = tiny felt step.
	const zzLineU = u < f.innerThreshold;
	const zzLineV = v < f.outerThreshold;
	let zu = zzLineU ? zzuNeg : zzuPos;
	let zv = zzLineV ? zzvNeg : zzvPos;

	// Add final cross-coupling layer for more intricate movement
	let finalU = zu * 0.85 + zv * 0.15;
	let finalV = zv * 0.85 + zu * 0.15;

	//! PAGODA (below is noiseScale and scaleOffset)
	//! 2
	//! 0.001
	//! 2
	/* 	let zu = ZZ(u, 2.1, 5.5, 0.01) * MULTIPLIER;
	let zv = ZZ(v, 2.1, 5.5, 0.01) * MULTIPLIER; */

	FLOW.x = finalU;
	FLOW.y = finalV;
	FLOW.zzLine = zzLineU || zzLineV;
	return FLOW;
}
