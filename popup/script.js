import Grid from "./Grid.js";
import Tile from "./Tile.js";

const gameBoard = document.getElementById("game-board");
const newGameBtn = document.getElementById("new-game-btn");

// Keys pressed while tiles slide are played right after (at most this many)
const MAX_QUEUED_KEYS = 2;
const WIN_VALUE = 2048;

let grid;
let score = 0;
let hasWon = false;
let isMoving = false;
let isInputLocked = false;
let queuedKeys = [];

function startNewGame(btnClick = false) {
	const savedBoard = btnClick ? null : loadSavedBoard();
	if (savedBoard) {
		generatePrevBoard(savedBoard);
		score = Number(localStorage.getItem("2048-whiz-score")) || 0;
		hasWon =
			localStorage.getItem("2048-whiz-won") === "true" ||
			savedBoard.some((value) => value >= WIN_VALUE);
	} else {
		generateNewBoard();
		score = 0;
		hasWon = false;
		localStorage.setItem("2048-whiz-score", 0);
		localStorage.removeItem("2048-whiz-won");
	}

	setScore();
	addOverlays();
	resetInput();
}

newGameBtn.addEventListener("click", () => {
	// Drop focus so a later Space/Enter doesn't press the button again
	newGameBtn.blur();
	startNewGame(true);
});
startNewGame();

// Showing the current and best score
function setScore() {
	document.getElementById("score").innerText = score;
	document.getElementById("best").innerText =
		localStorage.getItem("2048-whiz-highscore") || 0;
}

// Adding merged tile values to the score and saving the best score
function addScore(points) {
	if (points === 0) return;
	score += points;
	localStorage.setItem("2048-whiz-score", score);
	if (score > (Number(localStorage.getItem("2048-whiz-highscore")) || 0)) {
		localStorage.setItem("2048-whiz-highscore", score);
	}
	setScore();
}

// Returns the saved board, or null if there is none or it is corrupt
function loadSavedBoard() {
	try {
		const board = JSON.parse(localStorage.getItem("2048-whiz-gameState"));
		const isTile = (v) => v === 0 || (Number.isInteger(v) && v >= 2 && Math.log2(v) % 1 === 0);
		if (Array.isArray(board) && board.length === 16 && board.every(isTile) && board.some((v) => v > 0)) {
			return board;
		}
	} catch {
		// Not valid JSON: fall through and start a new game
	}
	return null;
}

// Generating previous state of the board
function generatePrevBoard(prevState) {
	gameBoard.innerHTML = "";
	grid = new Grid(gameBoard);
	grid.cells.forEach((cell, index) => {
		if (prevState[index] != 0) {
			cell.tile = new Tile(gameBoard, prevState[index]);
		}
	});
}

// Clearing the board and generating new board
function generateNewBoard() {
	gameBoard.innerHTML = "";
	grid = new Grid(gameBoard);
	grid.randomEmptyCell().tile = new Tile(gameBoard);
	grid.randomEmptyCell().tile = new Tile(gameBoard);
	localStorage.setItem(
		"2048-whiz-gameState",
		JSON.stringify(grid.cellsByValue.flat())
	);
}

// Adds the "Game Over" and "You Win!" messages to the gameBoard
function addOverlays() {
	gameBoard.appendChild(
		createOverlay("game-over", "Game Over", "restart", "Play Again", () =>
			startNewGame(true)
		)
	);
	const gameWon = createOverlay("game-won", "You Win!", "keep-going", "Keep Going", () => {
		gameWon.classList.remove("show");
		isInputLocked = false;
	});
	gameBoard.appendChild(gameWon);
}

function createOverlay(id, text, buttonId, buttonText, onClick) {
	const overlay = document.createElement("div");
	overlay.className = "overlay";
	overlay.id = id;

	const textDiv = document.createElement("div");
	textDiv.textContent = text;
	overlay.appendChild(textDiv);

	const button = document.createElement("button");
	button.id = buttonId;
	button.textContent = buttonText;
	button.addEventListener("click", () => {
		button.blur();
		onClick();
	});
	overlay.appendChild(button);
	return overlay;
}

const moves = {
	ArrowUp: [canMoveUp, moveUp],
	ArrowDown: [canMoveDown, moveDown],
	ArrowLeft: [canMoveLeft, moveLeft],
	ArrowRight: [canMoveRight, moveRight],
};

document.addEventListener("keydown", (e) => {
	if (!moves[e.key] || isInputLocked) return;
	if (isMoving) {
		if (queuedKeys.length < MAX_QUEUED_KEYS) queuedKeys.push(e.key);
		return;
	}
	handleInput(e.key);
});

function resetInput() {
	isMoving = false;
	isInputLocked = false;
	queuedKeys = [];
}

// Plays the next key that was pressed while tiles were sliding
function playQueuedKey() {
	const key = queuedKeys.shift();
	if (key) handleInput(key);
}

async function handleInput(key) {
	const [canMoveThisWay, moveThisWay] = moves[key];
	if (!canMoveThisWay()) {
		playQueuedKey();
		return;
	}
	const moveGrid = grid;
	isMoving = true;
	await moveThisWay();
	// A new game was started while this move was animating: drop this move
	if (grid !== moveGrid) return;
	isMoving = false;

	const mergedValues = grid.cells.map((cell) => cell.mergeTiles());
	addScore(mergedValues.reduce((sum, value) => sum + value, 0));
	const justWon = !hasWon && mergedValues.some((value) => value >= WIN_VALUE);
	if (justWon) {
		hasWon = true;
		localStorage.setItem("2048-whiz-won", "true");
	}

	const newTile = new Tile(gameBoard);
	grid.randomEmptyCell().tile = newTile;
	localStorage.setItem(
		"2048-whiz-gameState",
		JSON.stringify(grid.cellsByValue.flat())
	);

	if (!canMoveUp() && !canMoveDown() && !canMoveLeft() && !canMoveRight()) {
		isInputLocked = true;
		queuedKeys = [];
		const gameOver = document.getElementById("game-over");
		localStorage.setItem("2048-whiz-score", 0);
		localStorage.removeItem("2048-whiz-gameState");
		localStorage.removeItem("2048-whiz-won");
		newTile.awaitForTransition(true).then(() => {
			setTimeout(() => {
				gameOver.classList.add("show");
			}, 500);
		});
		return;
	}

	if (justWon) {
		// Pause until the player chooses to keep going
		isInputLocked = true;
		queuedKeys = [];
		const gameWon = document.getElementById("game-won");
		newTile.awaitForTransition(true).then(() => {
			setTimeout(() => {
				gameWon.classList.add("show");
			}, 300);
		});
		return;
	}

	playQueuedKey();
}

function moveUp() {
	return slideTiles(grid.cellsByColumn);
}

function moveDown() {
	return slideTiles(grid.cellsByColumn.map((col) => [...col].reverse()));
}

function moveLeft() {
	return slideTiles(grid.cellsByRow);
}

function moveRight() {
	return slideTiles(grid.cellsByRow.map((row) => [...row].reverse()));
}

function slideTiles(cells) {
	return Promise.all(
		cells.flatMap((group) => {
			let promises = [];
			for (let i = 1; i < group.length; i++) {
				const cell = group[i];
				if (!cell.tile) continue;

				let lastValidCell;
				for (let j = i - 1; j >= 0; j--) {
					const moveToCell = group[j];
					if (!moveToCell.canAccept(cell)) break;
					lastValidCell = moveToCell;
				}

				if (lastValidCell != null) {
					promises.push(cell.tile.awaitForTransition());
					if (lastValidCell.tile != null) {
						lastValidCell.mergeTile = cell.tile;
					} else {
						lastValidCell.tile = cell.tile;
					}
					cell.tile = null;
				}
			}
			return promises;
		})
	);
}

function canMoveUp() {
	return canMove(grid.cellsByColumn);
}

function canMoveDown() {
	return canMove(grid.cellsByColumn.map((column) => [...column].reverse()));
}

function canMoveLeft() {
	return canMove(grid.cellsByRow);
}

function canMoveRight() {
	return canMove(grid.cellsByRow.map((row) => [...row].reverse()));
}

function canMove(cells) {
	return cells.some((group) => {
		return group.some((cell, index) => {
			if (index === 0) return false;
			if (!cell.tile) return false;
			const moveToCell = group[index - 1];
			return moveToCell.canAccept(cell);
		});
	});
}
