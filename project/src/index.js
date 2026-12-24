console.log(fxhash);
console.log(fxrand());

const sp = new URLSearchParams(window.location.search);
console.log(sp);

let composition_params;

composition_params = generate_composition_params();
//console.log(composition_params);

var {shape_type, ellipse_num, line_num, rectangle_num, bg_mode, border_mode, format_mode, palette_mode, angle_mode} =
	composition_params; // unpacking parameters we need in main.js and turning them into globals

//console.log(shape_type, ellipse_num, line_num, rectangle_num, bg_mode, border_mode, format_mode, palette_mode, angle_mode);
// this is how to define parameters
$fx.params([
	{
		id: 'shape_type',
		name: 'Type of',
		type: 'select',
		//default: Math.PI,
		options: {
			options: ['ellipse', 'rectangle'],
		},
	},
]);
console.log($fx.getParam('shape_type'));
// this is how features can be defined
$fx.features({
	shape_type: $fx.getParam('shape_type'),
});

// log the parameters, for debugging purposes, artists won't have to do that
console.log('Current param values:');

// Added addtional transformation to the parameter for easier usage
// e.g. color.hex.rgba, color.obj.rgba.r, color.arr.rgb[0]
console.log($fx.getParams());

// ============================================================================
// ParamsPanel (library/utils/paramsPanel.js) — project boot
// ============================================================================
if (typeof ParamsPanel !== "undefined") {
	ParamsPanel.init({
		storageKey: USER_PALETTES_KEY,
		features: {
			paletteCreator: true, // custom palettes, next to the PNG swatches (setupPaletteManager in sketch.js)
			presentation: true,
		},
	});
	// After ParamsPanel builds the form (it waits for DOMContentLoaded while loading)
	const finishPanel = () => {
		if (typeof groupParamControls === "function") groupParamControls();
		if (typeof PaletteEditor !== "undefined") PaletteEditor.init({storageKey: USER_PALETTES_KEY});
	};
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", finishPanel);
	else finishPanel();
}
