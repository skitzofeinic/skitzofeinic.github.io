/*
 * "How it sees" behind the does ai bin it card, from that project's own data: four of its
 * TrashNet example photos (MIT), pixelated. A red 3×3 filter steps across each one, and the
 * pixels it has passed show DABI 1.2's real first-layer response there, in the colour of the
 * Dutch bin, ending on the model's real prediction. Then the next photo. It moves in hard steps,
 * like that site's animations. The data comes from src/data/bin-scenes.json, made from the
 * project's explainer data (conv1 weights, example photos and probabilities).
 */

import data from "../data/bin-scenes.json";
import { runCardCanvas } from "./card-canvas";

/* one filter step per frame */
const FPS = 15;
/* seconds the finished photo stays lit, with its prediction, before the next one */
const HOLD = 2.2;
/* the filter's red, from does ai bin it */
const FILTER = "#ef233c";
/* the Dutch bins' colours, lifted a little to read on the blue page */
const BIN: Record<string, string> = {
	paper: "#5aa9ff",
	glass: "#ffc627",
	plastic: "#ff6b0b",
	metal: "#ff6b0b",
	residual: "#b4b4bb",
};

const N = data.grid;
const bytes = (hex: string) => Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16));
const scenes = data.scenes.map((s) => ({
	...s,
	pixels: bytes(s.pixels),
	activation: Float32Array.from(bytes(s.activation), (v) => v / 255),
}));

/* stride 2: the filter skips every other pixel, so a pass takes seconds and not minutes */
const starts: number[] = [];
for (let s = 0; s + 3 <= N; s += 2) starts.push(s);
/* on an even grid stride 2 stops one short of the edge, so the last window sits flush with it */
if (starts[starts.length - 1] + 3 < N) starts.push(N - 3);
const windows: [number, number][] = [];
for (const r of starts) for (const c of starts) windows.push([c, r]);
const firstStep = new Int32Array(N * N).fill(windows.length);
windows.forEach(([wc, wr], step) => {
	for (let r = wr; r < wr + 3; r++)
		for (let c = wc; c < wc + 3; c++) firstStep[r * N + c] = Math.min(firstStep[r * N + c], step);
});
const PERIOD = windows.length / FPS + HOLD;

function startBin(canvas: HTMLCanvasElement) {
	const font = getComputedStyle(canvas).fontFamily;

	runCardCanvas(canvas, FPS, (ctx, w, h, t) => {
		/* a square grid on the card's right, away from the text, with room for the prediction below */
		const pitch = Math.max(6, Math.floor(Math.min((h - 64) / N, (w * 0.6) / N)));
		const side = pitch - Math.max(1, Math.round(pitch / 7));
		const x0 = w - N * pitch - 16;
		const y0 = (h - N * pitch - 24) / 2;

		const scene = scenes[Math.floor(t / PERIOD) % scenes.length];
		const step = Math.floor((t % PERIOD) * FPS);
		/* held still (reduced motion), the first photo shows fully seen */
		const done = t === 0 || step >= windows.length;
		const colour = BIN[scene.label];

		for (let r = 0; r < N; r++)
			for (let c = 0; c < N; c++) {
				const i = r * N + c;
				if (done || firstStep[i] <= step) {
					/* seen: how strongly the filter answered here */
					ctx.fillStyle = colour;
					ctx.globalAlpha = 0.08 + 0.92 * scene.activation[i];
				} else {
					/* not yet seen: the photo itself */
					const p = i * 3;
					ctx.fillStyle = `rgb(${scene.pixels[p]}, ${scene.pixels[p + 1]}, ${scene.pixels[p + 2]})`;
					ctx.globalAlpha = 0.55;
				}
				ctx.fillRect(x0 + c * pitch, y0 + r * pitch, side, side);
			}
		ctx.globalAlpha = 1;

		if (!done) {
			const [wc, wr] = windows[step];
			ctx.strokeStyle = FILTER;
			ctx.lineWidth = 2;
			ctx.strokeRect(x0 + wc * pitch - 2, y0 + wr * pitch - 2, 3 * pitch + 2, 3 * pitch + 2);
		} else {
			/* the model's real answer for this photo */
			ctx.font = `11px ${font}`;
			ctx.textBaseline = "top";
			ctx.textAlign = "right";
			ctx.fillStyle = colour;
			ctx.fillText(`dabi 1.2: ${scene.predicted} ${scene.confidence}%`, x0 + N * pitch, y0 + N * pitch + 10);
		}
	});
}

document.querySelectorAll<HTMLCanvasElement>(".card-bin").forEach(startBin);
