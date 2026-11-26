/*
 * The shared loop behind the project cards' moving backdrops: a canvas filling its card,
 * sharp on high-density screens, redrawn at a set frame rate only while the card is on screen,
 * and drawn once and left still for viewers who ask for reduced motion.
 */

export type Paint = (ctx: CanvasRenderingContext2D, width: number, height: number, seconds: number) => void;

export function runCardCanvas(canvas: HTMLCanvasElement, fps: number, paint: Paint) {
	const box = canvas.parentElement!;
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	let w = 0;
	let h = 0;

	const layout = () => {
		w = box.clientWidth;
		h = box.clientHeight;
		if (!w || !h) return;
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	};
	const draw = (seconds: number) => {
		if (!w || !h) return;
		ctx.clearRect(0, 0, w, h);
		paint(ctx, w, h, seconds);
	};

	const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	layout();
	draw(0);
	canvas.classList.add("is-drawn");
	new ResizeObserver(() => {
		layout();
		draw(still ? 0 : performance.now() / 1000);
	}).observe(box);

	if (still) return;

	let visible = false;
	new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(box);
	let last = 0;
	const tick = (now: number) => {
		requestAnimationFrame(tick);
		if (!visible || now - last < 1000 / fps) return;
		last = now;
		draw(now / 1000);
	};
	requestAnimationFrame(tick);
}

/* a small random generator with a fixed seed, so a backdrop looks the same every visit */
export function seeded(seed: number) {
	let h = seed;
	return () => {
		h = Math.imul(h ^ (h >>> 15), 2246822507);
		h = Math.imul(h ^ (h >>> 13), 3266489909);
		return ((h ^= h >>> 16) >>> 0) / 4294967296;
	};
}
