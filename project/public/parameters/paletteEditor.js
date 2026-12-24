/**
 * Palette editor — gradient band with draggable anchors, on top of ParamsPanel's
 * custom palette generator (library/utils/paramsPanel.js).
 *
 * The generator's own colour inputs are hidden and used as the data channel: the editor
 * writes the final colours in them, so Save / Delete / Copy keep working as they are.
 * Anchors are stored next to the palette in localStorage so it can be edited again.
 *
 * Band: click = add an anchor · drag = move · double-click or Delete = remove.
 */
const PaletteEditor = (() => {
	const MIN_COLORS = 2;
	const MAX_COLORS = 256;
	const SLIDER_MAX = 64;
	const MAX_LOADED_ANCHORS = 16;

	let storageKey;
	let anchors = []; // [{pos: 0–1, color: "#rrggbb"}], sorted by pos
	let selected = null;
	let count = 16;
	let mode = "oklch";
	let ui; // editor elements
	let lib; // ParamsPanel's elements

	const clamp01 = (v) => Math.max(0, Math.min(1, v));

	// ---- Colours ----

	function colorAt(t) {
		const last = anchors[anchors.length - 1];
		if (t <= anchors[0].pos) return anchors[0].color;
		if (t >= last.pos) return last.color;
		const i = anchors.findIndex((a) => a.pos >= t);
		const a = anchors[i - 1];
		const b = anchors[i];
		return chroma.mix(a.color, b.color, (t - a.pos) / (b.pos - a.pos), mode).hex();
	}

	function buildColors() {
		return Array.from({length: count}, (_, i) => colorAt(i / (count - 1)));
	}

	function spread(colors) {
		return colors.map((color, i) => ({pos: i / (colors.length - 1), color}));
	}

	function parseColors(text) {
		return text
			.split(/[^0-9a-zA-Z#]+/)
			.filter(Boolean)
			.map((c) => [c, `#${c}`].find((v) => /^#/.test(v) && chroma.valid(v)))
			.filter(Boolean)
			.map((c) => chroma(c).hex());
	}

	// ---- Load a palette into the editor ----

	function readStored() {
		try {
			return JSON.parse(localStorage.getItem(storageKey)) || {};
		} catch {
			return {};
		}
	}

	function setAnchors(list) {
		anchors = list;
		selected = anchors[0];
	}

	function freeName(base) {
		let n = 2;
		while (paletteManager.getConfig(`${base}-${n}`)) n++;
		return `${base}-${n}`;
	}

	function load(name) {
		const config = typeof paletteManager !== "undefined" && paletteManager?.getConfig(name);
		if (!config) return;
		const saved = (config.source === "local" ? readStored() : window.PROJECT_PALETTES)?.[name]?.anchors;
		mode = config.mode;
		if (Array.isArray(saved) && saved.length >= 2) {
			setAnchors(saved.map(({pos, color}) => ({pos, color})));
			count = config.colors.length;
		} else {
			const colors = config.colors;
			const n = Math.min(colors.length, MAX_LOADED_ANCHORS);
			setAnchors(spread(Array.from({length: n}, (_, i) => colors[Math.round((i * (colors.length - 1)) / (n - 1))])));
			count = Math.min(MAX_COLORS, config.discrete ? colors.length : config.steps);
		}
		// A swatch / permanent palette can't be overwritten: suggest a new name
		lib.name.value = config.source === "local" ? name : freeName(name.replace(/\.\w+$/, ""));
		render();
	}

	// ---- Render ----

	function render() {
		anchors.sort((a, b) => a.pos - b.pos);
		const colors = buildColors();

		// One stripe per colour: what the sketch really gets
		const stripes = colors.map((c, i) => `${c} ${(i / count) * 100}% ${((i + 1) / count) * 100}%`);
		ui.band.style.background = `linear-gradient(to right, ${stripes.join(", ")})`;

		// Handles are reused, so a drag or the focus survives a render
		const handles = new Map([...ui.track.children].map((el) => [el.anchor, el]));
		for (const [anchor, el] of handles) if (!anchors.includes(anchor)) el.remove();
		for (const anchor of anchors) {
			const el = handles.get(anchor) ?? createHandle(anchor);
			const percent = Math.round(anchor.pos * 100);
			el.style.left = `${anchor.pos * 100}%`;
			el.style.backgroundColor = anchor.color;
			el.classList.toggle("is-selected", anchor === selected);
			el.setAttribute("aria-valuenow", String(percent));
			el.setAttribute("aria-valuetext", `${anchor.color} at ${percent}%`);
		}

		ui.color.value = selected.color;
		if (document.activeElement !== ui.hex) ui.hex.value = selected.color;
		if (document.activeElement !== ui.pos) ui.pos.value = String(Math.round(selected.pos * 1000) / 10);
		ui.remove.disabled = anchors.length <= 2;
		ui.slider.value = String(Math.min(count, SLIDER_MAX));
		if (document.activeElement !== ui.count) ui.count.value = String(count);
		ui.mode.value = mode;

		// Hand the result over to ParamsPanel's Save button
		lib.colors.value = colors.join(" ");
		lib.mode.value = mode;
		lib.steps.value = String(count);
		lib.discrete.checked = true;
	}

	// ---- Anchors ----

	function select(anchor) {
		selected = anchor;
		render();
	}

	function addAnchor(pos) {
		const anchor = {pos, color: colorAt(pos)};
		anchors.push(anchor);
		select(anchor);
		return anchor;
	}

	function removeAnchor(anchor) {
		if (anchors.length <= 2) return;
		const i = anchors.indexOf(anchor);
		if (i < 0) return;
		anchors.splice(i, 1);
		select(anchors[Math.min(i, anchors.length - 1)]);
	}

	function moveAnchor(anchor, pos) {
		anchor.pos = clamp01(pos);
		render();
	}

	function pointerPos(e) {
		const r = ui.band.getBoundingClientRect();
		return clamp01((e.clientX - r.left) / r.width);
	}

	function createHandle(anchor) {
		const el = document.createElement("button");
		el.type = "button";
		el.className = "palette-editor__handle";
		el.title = "Drag to move · double-click or Delete to remove";
		el.setAttribute("role", "slider");
		el.setAttribute("aria-label", "Colour anchor");
		el.setAttribute("aria-valuemin", "0");
		el.setAttribute("aria-valuemax", "100");
		el.anchor = anchor;
		el.addEventListener("pointerdown", (e) => {
			if (e.button !== 0) return;
			el.setPointerCapture(e.pointerId);
			select(anchor);
		});
		el.addEventListener("pointermove", (e) => {
			if (el.hasPointerCapture(e.pointerId)) moveAnchor(anchor, pointerPos(e));
		});
		el.addEventListener("focus", () => select(anchor));
		el.addEventListener("dblclick", () => removeAnchor(anchor));
		el.addEventListener("keydown", (e) => {
			const step = e.shiftKey ? 0.1 : 0.01;
			if (e.key === "ArrowLeft") moveAnchor(anchor, anchor.pos - step);
			else if (e.key === "ArrowRight") moveAnchor(anchor, anchor.pos + step);
			else if (e.key === "Delete" || e.key === "Backspace") {
				removeAnchor(anchor);
				[...ui.track.children].find((h) => h.anchor === selected)?.focus();
			} else return;
			e.preventDefault();
		});
		ui.track.appendChild(el);
		return el;
	}

	// ---- Copy as code ----

	function codeSnippet(name) {
		const anchorList = anchors.map(({pos, color}) => `{pos: ${pos}, color: "${color}"}`);
		const colorList = buildColors().map((c) => `"${c}"`);
		return `${JSON.stringify(name)}: {mode: "${mode}", discrete: true, anchors: [${anchorList.join(", ")}], colors: [${colorList.join(", ")}]},`;
	}

	// navigator.clipboard only exists on https / localhost, not on a LAN address
	// (http://192.168.x.x): fall back to copying a selection.
	async function copyText(text) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			const area = document.createElement("textarea");
			area.value = text;
			area.style.cssText = "position: fixed; opacity: 0;";
			document.body.appendChild(area);
			area.select();
			const copied = document.execCommand("copy");
			area.remove();
			return copied;
		}
	}

	// Copies what the editor shows, saved or not
	async function copyAsCode() {
		const name = lib.name.value.trim() || "palette";
		const copied = await copyText(codeSnippet(name));
		lib.status.textContent = copied ? `copied '${name}' — paste it in palettes/palettes.js` : "copy failed";
		lib.status.classList.toggle("is-error", !copied);
	}

	// ---- UI ----

	const MARKUP = `
		<div class="palette-editor__band" data-ref="band" title="Click to add an anchor. In the default direction, the right end is drawn first."></div>
		<div class="palette-editor__track" data-ref="track"></div>
		<div class="palette-editor__row">
			<input type="color" data-ref="color" aria-label="Anchor colour" />
			<input type="text" data-ref="hex" aria-label="Anchor colour (hex)" spellcheck="false" />
			<label class="palette-editor__field"><input type="number" data-ref="pos" min="0" max="100" step="0.1" aria-label="Anchor position" /> %</label>
			<button type="button" class="button" data-ref="remove"><span>Remove</span></button>
		</div>
		<div class="palette-editor__row">
			<span class="palette-editor__label">Colors</span>
			<input type="range" data-ref="slider" min="${MIN_COLORS}" max="${SLIDER_MAX}" step="1" aria-label="Number of colours" />
			<input type="number" data-ref="count" min="${MIN_COLORS}" max="${MAX_COLORS}" step="1" aria-label="Number of colours" />
		</div>
		<div class="palette-editor__row">
			<span class="palette-editor__label">Blend</span>
			<select data-ref="mode" aria-label="Colour interpolation"></select>
			<button type="button" class="button" data-ref="distribute" title="Space the anchors evenly"><span>Distribute</span></button>
			<button type="button" class="button" data-ref="reverse"><span>Reverse</span></button>
		</div>
		<input type="text" data-ref="paste" placeholder="paste colors: #ffffe0 #ffebb9 …" aria-label="Paste colours" spellcheck="false" />
	`;

	function bind() {
		ui.band.addEventListener("click", (e) => addAnchor(pointerPos(e)));
		ui.color.addEventListener("input", () => {
			selected.color = ui.color.value;
			render();
		});
		ui.hex.addEventListener("input", () => {
			const [color] = parseColors(ui.hex.value);
			if (!color) return;
			selected.color = color;
			render();
		});
		ui.pos.addEventListener("input", () => {
			if (ui.pos.value !== "") moveAnchor(selected, Number(ui.pos.value) / 100);
		});
		ui.remove.addEventListener("click", () => removeAnchor(selected));

		const setCount = (value) => {
			const n = Math.round(Number(value));
			if (!(n >= MIN_COLORS)) return;
			count = Math.min(MAX_COLORS, n);
			render();
		};
		ui.slider.addEventListener("input", () => setCount(ui.slider.value));
		ui.count.addEventListener("input", () => setCount(ui.count.value));
		// Leaving a field shows the value really in use
		for (const field of [ui.hex, ui.pos, ui.count]) field.addEventListener("blur", render);

		ui.mode.addEventListener("change", () => {
			mode = ui.mode.value;
			render();
		});
		ui.distribute.addEventListener("click", () => {
			anchors.forEach((a, i) => (a.pos = i / (anchors.length - 1)));
			render();
		});
		ui.reverse.addEventListener("click", () => {
			anchors.forEach((a) => (a.pos = 1 - a.pos));
			anchors.reverse();
			render();
		});
		ui.paste.addEventListener("input", () => {
			const colors = parseColors(ui.paste.value);
			if (colors.length < 2) return;
			setAnchors(spread(colors));
			render();
		});

		// Runs after ParamsPanel's own Save handler: keep the anchors with the palette
		lib.save.addEventListener("click", () => {
			if (lib.status.classList.contains("is-error")) return;
			const name = lib.name.value.trim();
			const stored = readStored();
			if (!stored[name]) return;
			stored[name].anchors = anchors.map(({pos, color}) => ({pos, color}));
			localStorage.setItem(storageKey, JSON.stringify(stored));
		});

		// Captured on the parent, so it replaces ParamsPanel's own Copy handler
		lib.copy.parentElement.addEventListener(
			"click",
			(e) => {
				if (!lib.copy.contains(e.target)) return;
				e.stopPropagation();
				copyAsCode();
			},
			true,
		);

		lib.select.addEventListener("change", () => load(lib.select.value));
	}

	/** Call once ParamsPanel has built its form. */
	function init(options) {
		const fieldset = document.querySelector(".palette-creator");
		const select = document.getElementById("param-palette");
		if (ui || !fieldset || !select || typeof chroma === "undefined") return;
		storageKey = options.storageKey;

		const configRow = fieldset.querySelector(".palette-config-row");
		lib = {
			select,
			name: fieldset.querySelector('input[type="text"]'),
			colors: fieldset.querySelector("textarea"),
			mode: configRow.querySelector("select"),
			steps: configRow.querySelector('input[type="number"]'),
			discrete: configRow.querySelector('input[type="checkbox"]'),
			save: fieldset.querySelector(".btn-save"),
			copy: fieldset.querySelector(".palette-actions .button:not(.btn-save, .btn-delete)"),
			status: fieldset.querySelector(".palette-status"),
		};

		const root = document.createElement("div");
		root.className = "palette-editor";
		root.innerHTML = MARKUP;
		ui = Object.fromEntries([...root.querySelectorAll("[data-ref]")].map((el) => [el.dataset.ref, el]));
		for (const option of lib.mode.options) ui.mode.add(new Option(option.textContent, option.value));

		// Replaced by the band and its controls
		fieldset.querySelector(".palette-preview").hidden = true;
		lib.colors.hidden = true;
		configRow.hidden = true;
		lib.name.after(root);

		setAnchors(spread(["#040038", "#cf7af8", "#ffffe0"]));
		bind();
		render();

		// Start from the palette on screen
		const loadCurrent = () => load(currentPaletteName);
		if (typeof paletteManager !== "undefined" && paletteManager) loadCurrent();
		else window.addEventListener("swatches:ready", loadCurrent, {once: true});
	}

	return {init};
})();
