const DARK_TEXT = "hsl(200, 25%, 10%)";
const LIGHT_TEXT = "#fff";
// One color per tile above 2048 (up to 131072) so big tiles stay distinct
const BIG_TILE_HUES = [265, 320, 0, 25, 145, 175];

// 2 to 2048 go from light to dark blue; bigger tiles get their own color
function tileColors(value) {
	const power = Math.log2(value);
	if (power <= 11) {
		const lightness = 100 - power * 8;
		return {
			background: `hsl(200, 50%, ${lightness}%)`,
			text: lightness > 50 ? DARK_TEXT : LIGHT_TEXT,
		};
	}
	const hue = BIG_TILE_HUES[(power - 12) % BIG_TILE_HUES.length];
	return { background: `hsl(${hue}, 55%, 32%)`, text: LIGHT_TEXT };
}

export default class Tile {
	#tileElement;
	#x;
	#y;
	#value;

	// New tiles are a 2 (90%) or a 4 (10%), as in the original game
	constructor(tileContainer, value = Math.random() < 0.9 ? 2 : 4) {
		this.#tileElement = document.createElement("div");
		this.#tileElement.classList.add("tile");
		tileContainer.append(this.#tileElement);
		this.value = value;
	}

	get value() {
		return this.#value;
	}

	set value(value) {
		this.#value = value;
		this.#tileElement.innerText = value;
		this.#tileElement.dataset.digits = String(value).length;
		const { background, text } = tileColors(value);
		this.#tileElement.style.setProperty("--tile-background", background);
		this.#tileElement.style.setProperty("--tile-text", text);
	}

	set x(value) {
		this.#x = value;
		this.#tileElement.style.setProperty("--x", value);
	}

	set y(value) {
		this.#y = value;
		this.#tileElement.style.setProperty("--y", value);
	}

	remove() {
		this.#tileElement.remove();
	}

	// Resolves when the tile's slide (or its "show" animation) finishes.
	// Falls back to a timeout so the game can never hang waiting for an event
	// that does not fire (e.g. when the browser cancels or restarts the transition).
	awaitForTransition(animation = false) {
		return new Promise((resolve) => {
			const eventName = animation ? "animationend" : "transitionend";
			const done = (e) => {
				// Only the slide counts; ignore e.g. the color fade after a merge
				if (e && !animation && e.propertyName !== "top" && e.propertyName !== "left") return;
				clearTimeout(timer);
				this.#tileElement.removeEventListener(eventName, done);
				resolve();
			};
			const timer = setTimeout(done, animation ? 300 : 150);
			this.#tileElement.addEventListener(eventName, done);
		});
	}
}
