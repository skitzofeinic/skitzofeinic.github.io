/*
 * A small listening brain behind a project card, after sonic topology's 3D brain map
 * (src/screens/Topology.tsx there): square nodes clustered into coloured lobes, links inside a
 * lobe in its colour, faint grey links between lobes, a wire sphere around it, slowly turning.
 * The nodes are made up here, not anyone's listening. Plain 2D canvas with a hand-rolled
 * perspective, no library.
 */

import { runCardCanvas, seeded } from "./card-canvas";

/* the brain map's cluster colours, green first, as in sonic topology's palette */
const LOBES = ["#34d399", "#a78bfa", "#fb923c", "#60a5fa", "#f472b6"];
const NODES_PER_LOBE = 14;
/* links per node to its nearest neighbours, like the map's k */
const K = 3;
/* radians a second around the vertical axis: the map's gentle auto-rotate */
const SPIN = 0.12;
/* looking down on the brain a little, as the map does */
const TILT = 0.35;
const FPS = 30;

type Node = { x: number; y: number; z: number; lobe: number; size: number };

/* lobes spread over the sphere, nodes bunched around each lobe's centre */
function buildBrain() {
	const rand = seeded(0x50f1c);
	const gauss = () => (rand() + rand() + rand() - 1.5) * 0.55;
	const nodes: Node[] = [];
	LOBES.forEach((_, lobe) => {
		const theta = (lobe / LOBES.length) * Math.PI * 2 + rand() * 0.4;
		const phi = (rand() - 0.5) * 1.2;
		const cx = Math.cos(theta) * Math.cos(phi) * 0.5;
		const cy = Math.sin(phi) * 0.5;
		const cz = Math.sin(theta) * Math.cos(phi) * 0.5;
		for (let i = 0; i < NODES_PER_LOBE; i++) {
			/* a few big nodes per lobe, most of them small: the map sizes nodes by listening time */
			const plays = Math.pow(rand(), 3) * 30 + 1;
			nodes.push({
				x: cx + gauss() * 0.45,
				y: cy + gauss() * 0.45,
				z: cz + gauss() * 0.45,
				lobe,
				size: Math.cbrt(plays),
			});
		}
	});

	/* each node linked to its nearest few, so lobes read as shapes and a few links cross over */
	const links: [number, number][] = [];
	const seen = new Set<string>();
	nodes.forEach((a, i) => {
		nodes
			.map((b, j) => ({ j, d: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 }))
			.filter(({ j }) => j !== i)
			.sort((p, q) => p.d - q.d)
			.slice(0, K)
			.forEach(({ j }) => {
				const key = i < j ? `${i}-${j}` : `${j}-${i}`;
				if (!seen.has(key)) {
					seen.add(key);
					links.push([i, j]);
				}
			});
	});
	return { nodes, links };
}

/* the wire sphere: lines of longitude and latitude, as points along each */
function buildSphere() {
	const lines: [number, number, number][][] = [];
	for (let m = 0; m < 8; m++) {
		const lon = (m / 8) * Math.PI;
		const line: [number, number, number][] = [];
		for (let s = 0; s <= 32; s++) {
			const lat = (s / 32) * Math.PI * 2;
			line.push([Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)]);
		}
		lines.push(line);
	}
	for (let p = 1; p < 6; p++) {
		const lat = (p / 6 - 0.5) * Math.PI;
		const line: [number, number, number][] = [];
		for (let s = 0; s <= 32; s++) {
			const lon = (s / 32) * Math.PI * 2;
			line.push([Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)]);
		}
		lines.push(line);
	}
	return lines;
}

function startBrain(canvas: HTMLCanvasElement) {
	const { nodes, links } = buildBrain();
	const sphere = buildSphere();

	runCardCanvas(canvas, FPS, (ctx, w, h, t) => {
		const angle = t * SPIN;
		const cosA = Math.cos(angle);
		const sinA = Math.sin(angle);
		const cosT = Math.cos(TILT);
		const sinT = Math.sin(TILT);
		/* the brain sits towards the card's right, away from the text */
		const cx = w * 0.7;
		const cy = h * 0.55;
		const scale = Math.min(w * 0.5, h * 0.7);
		/* spin, tilt, then a soft perspective; depth is kept to dim the far side */
		const project = (x: number, y: number, z: number) => {
			const x1 = x * cosA - z * sinA;
			const z1 = x * sinA + z * cosA;
			const y1 = y * cosT - z1 * sinT;
			const z2 = y * sinT + z1 * cosT;
			const p = 2.6 / (2.6 + z2);
			return { x: cx + x1 * scale * p, y: cy - y1 * scale * p, depth: z2, p };
		};

		ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
		ctx.lineWidth = 0.75;
		for (const line of sphere) {
			ctx.beginPath();
			line.forEach(([x, y, z], i) => {
				const s = project(x * 1.15, y * 1.15, z * 1.15);
				if (i) ctx.lineTo(s.x, s.y);
				else ctx.moveTo(s.x, s.y);
			});
			ctx.stroke();
		}

		const at = nodes.map((n) => project(n.x, n.y, n.z));

		ctx.lineWidth = 1;
		for (const [i, j] of links) {
			const a = nodes[i];
			const same = a.lobe === nodes[j].lobe;
			ctx.strokeStyle = same ? LOBES[a.lobe] : "rgb(200, 200, 210)";
			ctx.globalAlpha = same ? 0.45 : 0.15;
			ctx.beginPath();
			ctx.moveTo(at[i].x, at[i].y);
			ctx.lineTo(at[j].x, at[j].y);
			ctx.stroke();
		}

		/* far nodes first, so near ones draw over them */
		const order = nodes.map((_, i) => i).sort((i, j) => at[j].depth - at[i].depth);
		for (const i of order) {
			const s = at[i];
			const side = 3 * nodes[i].size * s.p;
			ctx.globalAlpha = 0.55 + 0.45 * (1 - (s.depth + 1) / 2);
			ctx.fillStyle = LOBES[nodes[i].lobe];
			ctx.fillRect(s.x - side / 2, s.y - side / 2, side, side);
		}
		ctx.globalAlpha = 1;
	});
}

document.querySelectorAll<HTMLCanvasElement>(".card-brain").forEach(startBrain);
