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

// p5's random() (same LCG), state taken over from p5 by syncMoverRandom()
let rngState = 0;
function syncMoverRandom() {
	rngState = p5.instance._lcg_random_state >>> 0;
}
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
	const sign = fFract(x / 4) < 0.5 ? r : -r;
	x = mAbs(fFract(x / 2) - 0.5);
	if (x > m) return sign * (1 - x * 2);
	const q = x / m;
	return sign * (1 - (x * q * q * (2 - q) + m));
}

// ============================================================================
// SHARED STATE
// ============================================================================

let NOISE = null; // p5 noise(), bound once
let lastColor = null; // colour currently set as fillStyle by Mover.show()
let sharedCurve = null; // same curve for every mover of a render

// Call before creating the movers
function resetMovers() {
	sharedCurve = null;
}

// Call once the movers exist, before the first move() / show()
function startMovers() {
	syncMoverRandom();
	lastColor = null;
	NOISE = p5.instance.noise.bind(p5.instance);
}

class Mover {
	constructor(x, y, scl1, scl2, scl3, sclOffset1, sclOffset2, sclOffset3, amplitude1, amplitude2, xMin, xMax, yMin, yMax, isBordered, rseed, nseed, preCalculatedPalette) {
		this.cfg = ACTIVE_CONFIG;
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
		// Scaled by pixel density so the particles keep the same visual weight — see
		// particleDensityScale() in library/utils/utils.js for why the raw size does not.
		const baseSize = this.cfg.render.particleSize;
		const densityScale = typeof particleDensityScale === "function" ? particleDensityScale() : 1;
		this.s = random([baseSize]) * CONFIG_MULTIPLIER * densityScale;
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
		sharedCurve ??= {
			scale1: scl1,
			scale2: scl2,
			scale3: scl3,
			scaleOffset1: sclOffset1,
			scaleOffset2: sclOffset2,
			scaleOffset3: sclOffset3,
			noiseScale: this.cfg.noise.noiseScale,
			xMin,
			yMin,
			xMax,
			yMax,
			rseed,
			nseed,
			xMinW: xMin * width,
			xMaxW: xMax * width,
			yMinH: yMin * height,
			yMaxH: yMax * height,
			xMinH: xMin * height,
			xMaxH: xMax * height,
			yMinW: yMin * width,
			yMaxW: yMax * width,
		};
		this.curve = sharedCurve;
		this.width = width;
		this.height = height;
		this.xRandDivider = this.cfg.motion.xDiv;
		this.yRandDivider = this.cfg.motion.yDiv;
		this.xRandSkipper = 0;
		this.yRandSkipper = 0;
		this.xRandSkipperOffset = this.cfg.motion.skipper;
		this.yRandSkipperOffset = this.cfg.motion.skipper;
		this.xMin = xMin;
		this.xMax = xMax;
		this.yMin = yMin;
		this.yMax = yMax;
		this.isBordered = isBordered;
		this.hasBeenOutside = false;

		// Start from the last color (inverted progression)
		this.colorIndex = this.palette.length - 1;

		// Pre-calculate padding values
		const wrapPaddingFactor = typeof WRAP_PADDING_FACTOR !== "undefined" ? WRAP_PADDING_FACTOR : 0.1;
		this.wrapPaddingX = (min(width, height) * wrapPaddingFactor) / width;
		this.wrapPaddingY = ((min(width, height) * wrapPaddingFactor) / height) * ARTWORK_RATIO;
		this.reentryOffsetX = (min(width, height) * reentryFactor(this.cfg.wrap.reentry)) / width;
		this.reentryOffsetY = (min(width, height) * reentryFactor(this.cfg.wrap.reentry)) / height;
		this.wrapPaddingMultiplier = 1; //! or 0.5

		// Pre-calculate bounds
		this.minBoundX = (this.xMin - this.wrapPaddingX) * width;
		this.maxBoundX = (this.xMax + this.wrapPaddingX) * width;
		this.minBoundY = (this.yMin - this.wrapPaddingY) * height;
		this.maxBoundY = (this.yMax + this.wrapPaddingY) * height;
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
		superCurve(this.x, this.y, this.amplitude1, this.amplitude2, this.curve, this.cfg);

		// Update position with slight randomization
		const motion = this.cfg.motion;
		if (motion.skipper) {
			this.xRandSkipperOffset = fMap(frameCount, 0, maxFrames * motion.skipperFrames, motion.skipper, 0, true);
			this.yRandSkipperOffset = fMap(frameCount, 0, maxFrames * motion.skipperFrames, motion.skipper, 0, true);
		}
		this.xRandSkipper = fRandom(-this.xRandSkipperOffset, this.xRandSkipperOffset) * CONFIG_MULTIPLIER;
		this.yRandSkipper = fRandom(-this.yRandSkipperOffset, this.yRandSkipperOffset) * CONFIG_MULTIPLIER;
		if (motion.reentryDecay) {
			this.reentryOffsetX = fMap(frameCount, 0, maxFrames / 1.01, this.reentryOffsetX, 0.001);
			this.reentryOffsetY = fMap(frameCount, 0, maxFrames / 1.01, this.reentryOffsetY, 0.001);
		}
		this.x += (OUT[0] * CONFIG_MULTIPLIER) / this.xRandDivider + this.xRandSkipper;
		this.y += (OUT[1] * CONFIG_MULTIPLIER) / this.yRandDivider + this.yRandSkipper;

		// Map frame progression to color index, inverted (last to first)
		let maxColorIndex = this.palette.length - 1;
		let mappedFrame = fMap(frameCount, 0, maxFrames / motion.colorDivider, maxColorIndex, 0, true);
		this.colorIndex = Math.floor(mappedFrame);

		this.currentColor = this.palette[this.colorIndex];

		if (this.isBordered) {
			// Wrap to opposite side with slight offset
			if (this.isOutside()) {
				this.hasBeenOutside = true;
			}
			if (this.x < this.minBoundX) {
				this.x = (this.xMax + this.wrapPaddingX * this.wrapPaddingMultiplier - fRandom(0, this.reentryOffsetX)) * this.width;
			} else if (this.x > this.maxBoundX) {
				this.x = (this.xMin - this.wrapPaddingX * this.wrapPaddingMultiplier + fRandom(0, this.reentryOffsetX)) * this.width;
			}

			if (this.y < this.minBoundY) {
				this.y = (this.yMax + this.wrapPaddingY * this.wrapPaddingMultiplier - fRandom(0, this.reentryOffsetY)) * this.height;
			} else if (this.y > this.maxBoundY) {
				this.y = (this.yMin - this.wrapPaddingY * this.wrapPaddingMultiplier + fRandom(0, this.reentryOffsetY)) * this.height;
			}
		} else {
			// Reset to initial position if not bordered
			if (this.isOutside()) {
				this.x = this.initX;
				this.y = this.initY;
			}
		}

		this.a = this.isOutside() ? 0 : this.initAlpha;
	}
	isOutside() {
		return this.x < this.minBoundX || this.x > this.maxBoundX || this.y < this.minBoundY || this.y > this.maxBoundY;
	}
}

// ============================================================================
// WRAP HELPERS
// ============================================================================

function reentryFactor(reentry) {
	return Array.isArray(reentry) ? random(reentry[0], reentry[1]) : reentry;
}

// ============================================================================
// SUPERCURVE MODES
// ============================================================================

//! un / vn
const FLOW_MODES = {
	//! sine x cos
	sine: (nx, ny, s) => [
		mSin(nx * (s.scale1 * s.scaleOffset1) + s.rseed) + mCos(nx * (s.scale2 * s.scaleOffset2) + s.rseed) - mSin(nx * (s.scale3 * s.scaleOffset3) + s.rseed),
		mCos(ny * (s.scale1 * s.scaleOffset1) + s.rseed) + mSin(ny * (s.scale2 * s.scaleOffset2) + s.rseed) - mCos(ny * (s.scale3 * s.scaleOffset3) + s.rseed),
	],
	//! noise
	noise: (nx, ny, s) => [
		NOISE(nx * (s.scale1 * s.scaleOffset1) + s.rseed) + NOISE(nx * (s.scale2 * s.scaleOffset2) + s.rseed) - NOISE(nx * (s.scale3 * s.scaleOffset3) + s.rseed),
		NOISE(mCos(ny * (s.scale1 * s.scaleOffset1) + s.rseed)) + NOISE(ny * (s.scale2 * s.scaleOffset2) + s.rseed) - NOISE(ny * (s.scale3 * s.scaleOffset3) + s.rseed),
	],
	//! noise x SineCos
	noiseSine: (nx, ny, s) => [
		NOISE(mSin(nx * (s.scale1 * s.scaleOffset1) + s.rseed)) + NOISE(mCos(nx * (s.scale2 * s.scaleOffset2) + s.rseed)) - NOISE(mSin(nx * (s.scale3 * s.scaleOffset3) + s.rseed)),
		NOISE(mCos(ny * (s.scale1 * s.scaleOffset1) + s.rseed)) + NOISE(mSin(ny * (s.scale2 * s.scaleOffset2) + s.rseed)) - NOISE(mCos(ny * (s.scale3 * s.scaleOffset3) + s.rseed)),
	],
};

//! [maxU, maxV, minU, minV]
const BOUNDS_MODES = {
	//! pNoise x SineCos
	pNoise: (nx, ny, s, b) => {
		const ns = s.noiseScale;
		return [
			fMap(fOct(ny * (s.scale1 * s.scaleOffset1) + s.rseed, ny * (s.scale2 * s.scaleOffset3) + s.rseed, ns[0], 1, b.octave), -b.input, b.input, b.maxU[0], b.maxU[1], true),
			fMap(fOct(nx * (s.scale2 * s.scaleOffset1) + s.rseed, nx * (s.scale1 * s.scaleOffset2) + s.rseed, ns[1], 2, b.octave), -b.input, b.input, b.maxV[0], b.maxV[1], true),
			fMap(fOct(ny * (s.scale3 * s.scaleOffset1) + s.rseed, ny * (s.scale1 * s.scaleOffset3) + s.rseed, ns[2], 0, b.octave), -b.input, b.input, b.minU[0], b.minU[1], true),
			fMap(fOct(nx * (s.scale1 * s.scaleOffset2) + s.rseed, nx * (s.scale3 * s.scaleOffset3) + s.rseed, ns[3], 3, b.octave), -b.input, b.input, b.minV[0], b.minV[1], true),
		];
	},
	//! center focused introverted
	centerIntroverted: (nx, ny, s) => [
		fMap(ny, s.xMinW, s.xMaxW, 3, -3, true),
		fMap(nx, s.yMinH, s.yMaxH, 3, -3, true),
		fMap(ny, s.xMinW, s.xMaxW, -3, 3, true),
		fMap(nx, s.yMinH, s.yMaxH, -3, 3, true),
	],
	//! center focused extroverted
	centerExtroverted: (nx, ny, s) => [
		fMap(nx, s.xMinW, s.xMaxW, 3, -3, true),
		fMap(ny, s.yMinH, s.yMaxH, 3, -3, true),
		fMap(nx, s.xMinW, s.xMaxW, -3, 3, true),
		fMap(ny, s.yMinH, s.yMaxH, -3, 3, true),
	],
	//! Wobbly noise square and stuff
	wobbly: (nx, ny, s) => [
		fMap(NOISE(ny * (s.scale1 * s.scaleOffset1) + s.nseed), 0, 1, 0, 3, true),
		fMap(NOISE(nx * (s.scale2 * s.scaleOffset2) + s.nseed), 0, 1, 0, 3, true),
		fMap(NOISE(ny * (s.scale2 * s.scaleOffset3) + s.nseed), 0, 1, -3, 0, true),
		fMap(NOISE(nx * (s.scale3 * s.scaleOffset1) + s.nseed), 0, 1, -3, 0, true),
	],
	//! Crayon mode
	crayon: () => [fRandom(0.001, 4), fRandom(0.001, 4), fRandom(-4, -0.001), fRandom(-4, -0.001)],
	//! Standard Mode
	standard: () => [1, 1, -1, -1],
};

//! [u, v]
const UV_MODES = {
	//! Introverted
	introverted: (un, vn, nx, ny, s, uv, [maxU, maxV, minU, minV]) => [
		fMap(vn, fMap(nx, s.xMinW, s.xMaxW, -uv.span, -uv.inner), fMap(nx, s.xMinW, s.xMaxW, uv.inner, uv.span), minU, maxU, true),
		fMap(un, fMap(ny, s.yMinH, s.yMaxH, -uv.span, -uv.inner), fMap(ny, s.yMinH, s.yMaxH, uv.inner, uv.span), minV, maxV, true),
	],
	//! Extroverted
	extroverted: (un, vn, nx, ny, s, uv, [maxU, maxV, minU, minV]) => [
		fMap(vn, fMap(ny, s.xMinW, s.xMaxW, -uv.span, -uv.inner), fMap(ny, s.xMinW, s.xMaxW, uv.inner, uv.span), minU, maxU, true),
		fMap(un, fMap(nx, s.yMinH, s.yMaxH, -uv.span, -uv.inner), fMap(nx, s.yMinH, s.yMaxH, uv.inner, uv.span), minV, maxV, true),
	],
	//! Equilibrium
	equilibrium: (un, vn, nx, ny, s, uv, [maxU, maxV, minU, minV]) => [
		fMap(vn, -0.000000000000000001, 0.000000000000000001, minU, maxU, true),
		fMap(un, -0.000000000000000001, 0.000000000000000001, minV, maxV, true),
	],
};

//! ZZ → [zu, zv]
const ZZ_RULES = {
	//! raw
	raw: (u, v, zzu, zzv) => [zzu, zzv],
	//! half (LIGNIS OG)
	half: (u, v, zzu, zzv) => [u < 0 ? u : zzu, v < 0 ? v : zzv],
	//! sym
	sym: (u, v, zzu, zzv) => [u < 0 ? -zzu : zzu, v < 0 ? -zzv : zzv],
	//! cross
	cross: (u, v, zzu, zzv) => [u < 0 ? -zzv : zzu, v < 0 ? -zzu : zzv],
	//! abs (negatives use zz.kNeg)
	abs: (u, v, zzu, zzv, zz, bounds) => [u < 0 ? -zzValue(Math.abs(u), zz.kNeg ?? zz.ku, zz.mapRangeU, zz, bounds[2], bounds[0]) : zzu, v < 0 ? -zzValue(Math.abs(v), zz.kNeg ?? zz.kv, zz.mapRangeV, zz, bounds[3], bounds[1]) : zzv],
};

// range: ZZ input range mapped onto [min, max] (null = raw ZZ). Smaller = the
// ZZ saturates against the bounds sooner = harder pattern, same max speed.
function zzValue(x, k, range, zz, min, max) {
	const z = fZZ(x, zz.m, zz.b, k);
	return range ? fMap(z, -range, range, min, max, true) : z;
}

// ============================================================================
// SUPERCURVE
// ============================================================================

// superCurve() writes its result here instead of allocating a vector per call
const OUT = new Float64Array(2);
function superCurve(x, y, amplitude1, amplitude2, s, cfg) {
	let nx = x,
		ny = y,
		octave = cfg.flow.octave,
		a1 = amplitude1,
		a2 = amplitude2;

	let dx = fOct(nx, ny, s.scale1, 0, octave);
	let dy = fOct(nx, ny, s.scale2, 2, octave);
	nx += dx * a1;
	ny += dy * a2;

	dx = fOct(nx, ny, s.scale1, 1, octave);
	dy = fOct(nx, ny, s.scale2, 3, octave);
	nx += dx * a1;
	ny += dy * a2;

	dx = fOct(nx, ny, s.scale1, 1, octave);
	dy = fOct(nx, ny, s.scale2, 2, octave);
	nx += dx * a1;
	ny += dy * a2;

	const [un, vn] = FLOW_MODES[cfg.flow.mode](nx, ny, s);
	const bounds = BOUNDS_MODES[cfg.bounds.mode](nx, ny, s, cfg.bounds);
	const [maxU, maxV, minU, minV] = bounds;
	const [u, v] = UV_MODES[cfg.uv.mode](un, vn, nx, ny, s, cfg.uv, bounds);

	const zz = cfg.zz;
	const zzu = zzValue(u, zz.ku, zz.mapRangeU, zz, minU, maxU);
	const zzv = zzValue(v, zz.kv, zz.mapRangeV, zz, minV, maxV);
	const [zu, zv] = ZZ_RULES[zz.rule](u, v, zzu, zzv, zz, bounds);

	OUT[0] = zu;
	OUT[1] = zv;
}
