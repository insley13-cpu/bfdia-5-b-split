const BATCH3_CRUMBLING = 144;
const BATCH3_GLASS = 145;
const BATCH3_GATE = 146;
const BATCH3_CONTAMINATED_LAVA = 147;
const BATCH3_FIRST_DIALOGUE = 148;
const BATCH3_LAST_DIALOGUE = BATCH3_FIRST_DIALOGUE + 9;
const BATCH3_META_PREFIX = '\tBATCH3:';
const DEFAULT_GLASS_WEIGHT = .65;
const CRUMBLE_TICKS = 24;

const batch3TileNames = ['Crumbling Block', 'Glass Block', 'Character Gate', 'Contaminated Lava',
	...Array.from({length:10}, (_, i) => 'Dialogue D' + (i + 1))];

function registerBatch3Tiles(properties) {
	for (let tile = BATCH3_CRUMBLING; tile <= BATCH3_LAST_DIALOGUE; tile++) {
		const shape = tile === BATCH3_CONTAMINATED_LAVA ? 103 : tile >= BATCH3_FIRST_DIALOGUE ? 0 : 1;
		const entry = properties[shape].slice(0, 18);
		entry[8] = entry[13] = entry[17] = false;
		entry[15] = true;
		entry[16] = 1;
		properties[tile] = entry;
	}
}

function drawBatch3Tile(ctx, tile) {
	if (tile === BATCH3_CRUMBLING) {
		ctx.fillStyle = '#9d693f';
		ctx.fillRect(0, 0, 30, 30);
		ctx.strokeStyle = '#543924';
		ctx.lineWidth = 2;
		ctx.strokeRect(1, 1, 28, 28);
		ctx.beginPath();
		ctx.moveTo(17, 1); ctx.lineTo(12, 10); ctx.lineTo(18, 15); ctx.lineTo(11, 21); ctx.lineTo(12, 30);
		ctx.moveTo(0, 17); ctx.lineTo(7, 14); ctx.lineTo(12, 10);
		ctx.moveTo(18, 15); ctx.lineTo(26, 19); ctx.lineTo(29, 17);
		ctx.stroke();
	} else if (tile === BATCH3_GLASS) {
		ctx.fillStyle = '#9ceaf08a';
		ctx.fillRect(0, 0, 30, 30);
		ctx.strokeStyle = '#57aecc';
		ctx.strokeRect(.5, .5, 29, 29);
		ctx.strokeStyle = '#efffff';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(5, 20); ctx.lineTo(20, 5);
		ctx.moveTo(7, 25); ctx.lineTo(25, 7);
		ctx.stroke();
	} else if (tile === BATCH3_GATE) {
		ctx.fillStyle = '#6f48a1';
		ctx.fillRect(0, 0, 30, 30);
		ctx.fillStyle = '#b798d6';
		for (let i = 4; i < 30; i += 7) ctx.fillRect(i, 3, 2, 24);
	} else if (tile === BATCH3_CONTAMINATED_LAVA) {
		ctx.fillStyle = '#a4452b';
		ctx.fillRect(0, 0, 30, 30);
		ctx.strokeStyle = '#b4b04d';
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.moveTo(0, 9); ctx.lineTo(7, 5); ctx.lineTo(15, 9); ctx.lineTo(23, 5); ctx.lineTo(30, 9);
		ctx.moveTo(0, 21); ctx.lineTo(8, 17); ctx.lineTo(15, 21); ctx.lineTo(23, 17); ctx.lineTo(30, 21);
		ctx.stroke();
	} else {
		const id = tile - BATCH3_FIRST_DIALOGUE + 1;
		ctx.strokeStyle = '#4ff4f3';
		ctx.fillStyle = '#4ff4f3';
		ctx.lineWidth = 1.5;
		ctx.strokeRect(3, 4, 24, 24);
		ctx.textAlign = 'center';
		ctx.font = 'bold 15px sans-serif';
		ctx.fillText('D', 15, 24);
		ctx.font = 'bold 9px sans-serif';
		ctx.fillText(String(id), 19, 12);
	}
}

function emptyBatch3Level() {
	return {dialogues:{}, gates:{}, coatings:[], glassWeight:DEFAULT_GLASS_WEIGHT};
}

let editorBatch3 = Array.from({length:3}, emptyBatch3Level);
let packBatch3 = [];
let activeBatch3Level = emptyBatch3Level();
let activeDialogueId = null;
let legacyDialogueActivated = false;
let editorDialogueId = 0;
const triggeredDialogues = new Set();
const crumblingTiles = new Map();
let batch3SettingsDialog;

function batch3MetadataPart(line = '') {
	const start = line.indexOf(BATCH3_META_PREFIX);
	return start < 0 ? '' : line.slice(start).split('\t').slice(0,2).join('\t');
}

function readBatch3Level(line) {
	const defaults = emptyBatch3Level();
	const part = batch3MetadataPart(line);
	if (!part) return defaults;
	try {
		const parsed = JSON.parse(part.slice(BATCH3_META_PREFIX.length));
		if (parsed.dialogues && typeof parsed.dialogues === 'object') {
			for (let id = 1; id <= 10; id++) {
				const entry = parsed.dialogues[id];
				if (!entry || !Array.isArray(entry.lines)) continue;
				const lines = entry.lines.filter(line => typeof line?.text === 'string' && Number.isInteger(line.char))
					.map(({char, face, text}) => ({char, face:face === 3 ? 3 : 2, text}));
				defaults.dialogues[id] = {lines, recruits:Array.isArray(entry.recruits)
					? entry.recruits.filter(index => Number.isInteger(index) && index >= 0 && index < 50) : []};
			}
		}
		if (parsed.gates && typeof parsed.gates === 'object') for (const [key, ids] of Object.entries(parsed.gates)) {
			if (/^\d+,\d+$/.test(key) && Array.isArray(ids)) defaults.gates[key] = ids.filter(Number.isInteger);
		}
		if (Array.isArray(parsed.coatings)) defaults.coatings = parsed.coatings.filter(key => /^\d+,\d+$/.test(key));
		if (Number.isFinite(parsed.glassWeight) && parsed.glassWeight > 0) defaults.glassWeight = parsed.glassWeight;
	} catch (error) {
		if (!(error instanceof SyntaxError || error instanceof TypeError)) throw error;
	}
	return defaults;
}

function placedDialogueIds(grid) {
	const ids = new Set();
	for (const row of grid ?? []) for (const tile of row) {
		if (tile === 8) ids.add(0);
		else if (tile >= BATCH3_FIRST_DIALOGUE && tile <= BATCH3_LAST_DIALOGUE)
			ids.add(tile - BATCH3_FIRST_DIALOGUE + 1);
	}
	return [...ids].sort((a,b) => a - b);
}

function serializeBatch3Level() {
	const config = editorBatch3[1];
	const grid = myLevel[1];
	const ids = placedDialogueIds(grid);
	const tileAt = key => {
		const [x,y] = key.split(',').map(Number);
		return grid[y]?.[x];
	};
	const dialogues = Object.fromEntries(Object.entries(config.dialogues).filter(([key]) => ids.includes(Number(key))));
	const gates = Object.fromEntries(Object.entries(config.gates).filter(([key]) => tileAt(key) === BATCH3_GATE));
	const coatings = config.coatings.filter(key => {
		const tile = tileAt(key);
		return tile !== undefined && solidTile(tile);
	});
	if (!Object.keys(dialogues).length && !Object.keys(gates).length && !coatings.length &&
		config.glassWeight === DEFAULT_GLASS_WEIGHT) return '';
	return BATCH3_META_PREFIX + JSON.stringify({dialogues,gates,coatings,glassWeight:config.glassWeight});
}

function resetBatch3Gameplay(spawnToRuntime) {
	activeBatch3Level = playMode >= 2 ? structuredClone(editorBatch3[1]) : structuredClone(packBatch3[currentLevel] ?? emptyBatch3Level());
	if (spawnToRuntime) for (const sequence of Object.values(activeBatch3Level.dialogues)) {
		sequence.recruits = sequence.recruits.map(index => spawnToRuntime[index]).filter(index => index >= 0);
		sequence.lines = sequence.lines.flatMap(line => line.char >= 50 ? [line] :
			spawnToRuntime[line.char] >= 0 ? [{...line,char:spawnToRuntime[line.char]}] : []);
	}
	activeDialogueId = null;
	legacyDialogueActivated = false;
	batch3TerrainDirty = false;
	triggeredDialogues.clear();
	crumblingTiles.clear();
}

function canPassBatch3Gate(entity, x, y) {
	return activeBatch3Level.gates[x + ',' + y]?.includes(entity.id) ?? false;
}

function batch3Landing(entity, y) {
	const row = Math.round(y / TILE_SIZE);
	if (Math.abs(y - row * TILE_SIZE) > .01) return;
	for (let col = Math.max(0, Math.floor((entity.x - entity.w) / TILE_SIZE));
		col < Math.min(levelWidth, Math.ceil((entity.x + entity.w) / TILE_SIZE)); col++) {
		const tile = thisLevel[row]?.[col];
		const key = col + ',' + row;
		if (tile === BATCH3_CRUMBLING && !crumblingTiles.has(key)) crumblingTiles.set(key, levelTimer + CRUMBLE_TICKS);
		if (tile === BATCH3_GLASS && entity.vy > 0 && entity.weight2 >= activeBatch3Level.glassWeight) {
			thisLevel[row][col] = 0;
			batch3TerrainDirty = true;
		}
	}
}

let batch3TerrainDirty = false;
function tickBatch3Terrain() {
	for (const [key, until] of crumblingTiles) {
		if (levelTimer < until) continue;
		crumblingTiles.delete(key);
		const [x,y] = key.split(',').map(Number);
		if (thisLevel[y]?.[x] !== BATCH3_CRUMBLING) continue;
		thisLevel[y][x] = 0;
		batch3TerrainDirty = true;
	}
	if (batch3TerrainDirty) {
		rebuildTerrainDrawing();
		batch3TerrainDirty = false;
	}
}

function drawStickyCoating(context, level, config, size = TILE_SIZE) {
	context.fillStyle = '#83b75abf';
	for (const key of config.coatings) {
		const [x,y] = key.split(',').map(Number);
		if (!level[y]?.[x] || !solidTile(level[y][x])) continue;
		const top = (halfBlock(level[y][x])?.offset ?? 0) * size / TILE_SIZE;
		context.fillRect(x * size, y * size + top, size, size * .10);
		for (const step of [.16,.44,.76]) {
			context.beginPath();
			context.arc((x + step) * size, y * size + top + size * .10, size * .048, 0, Math.PI);
			context.fill();
		}
	}
}

function tickNumberedDialogue() {
	if (cutScene === 1 || cutScene === 2) return;
	const actor = char[control];
	if (!actor || actor.charState !== 10 || actor.deathTimer < 30) return;
	forOverlappingTiles(actor.x, actor.y, actor.w, actor.h, tile => {
		if (tile < BATCH3_FIRST_DIALOGUE || tile > BATCH3_LAST_DIALOGUE) return false;
		const id = tile - BATCH3_FIRST_DIALOGUE + 1;
		if (triggeredDialogues.has(id)) return false;
		const sequence = activeBatch3Level.dialogues[id];
		if (!sequence) return false;
		triggeredDialogues.add(id);
		activeDialogueId = id;
		cLevelDialogueChar = sequence.lines.map(line => line.char);
		cLevelDialogueFace = sequence.lines.map(line => line.face);
		cLevelDialogueText = sequence.lines.map(line => line.text);
		if (sequence.lines.length) {
			cutScene = 1;
			cutSceneLine = 0;
			displayLine(currentLevel, 0);
		} else finishNumberedDialogue();
		return true;
	});
}

let legacyDialogue;
function finishNumberedDialogue() {
	const sequence = activeBatch3Level.dialogues[activeDialogueId];
	for (const index of sequence?.recruits ?? []) {
		const entity = char[index];
		if (entity?.charState === 9) {
			entity.charState = 10;
			entity.expr = charModels[entity.id].defaultExpr;
		}
	}
	activeDialogueId = null;
	[cLevelDialogueChar, cLevelDialogueFace, cLevelDialogueText] = legacyDialogue;
	cutScene = 2;
}

function syncEditorDialoguePage(delta = 0) {
	const ids = placedDialogueIds(myLevel[1]);
	const index = ids.indexOf(editorDialogueId);
	const id = ids[Math.max(0, Math.min(ids.length - 1, Math.max(0, index) + delta))] ?? 0;
	if (id !== editorDialogueId) {
		deselectAllTextBoxes();
		editingTextBox = false;
		editorDialogueId = id;
		myLevelDialogue[1] = dialogueLinesForEditor();
		diaTabScrollBar = 0;
		diaDropdown = -1;
		generateDialogueTextBoxes();
	}
	return {ids, id};
}

let editorLegacyDialogue = [];
function dialogueLinesForEditor() {
	if (!editorDialogueId) return editorLegacyDialogue;
	const dialogues = editorBatch3[1].dialogues;
	dialogues[editorDialogueId] ??= {lines:[],recruits:[]};
	return dialogues[editorDialogueId].lines;
}

function resetBatch3EditorPage() {
	editorDialogueId = 0;
	editorLegacyDialogue = myLevelDialogue[1];
}

function openBatch3Settings() {
	if (!batch3SettingsDialog) {
		batch3SettingsDialog = document.createElement('dialog');
		batch3SettingsDialog.id = 'batch3-settings';
		document.body.append(batch3SettingsDialog);
	}
	const dialog = batch3SettingsDialog;
	dialog.innerHTML = '<form><h2>Puzzle settings</h2><div data-fields></div><button type="submit">Apply</button> <button type="button" data-cancel>Cancel</button></form>';
	const form = dialog.querySelector('form');
	const fields = dialog.querySelector('[data-fields]');
	const draft = structuredClone(editorBatch3[1]);
	const group = name => {
		const section = document.createElement('fieldset');
		const title = document.createElement('legend');
		title.textContent = name;
		section.append(title);
		fields.append(section);
		return section;
	};
	const checkbox = (section, text, checked, apply) => {
		const label = document.createElement('label');
		const input = document.createElement('input');
		input.type = 'checkbox';
		input.checked = checked;
		input.onchange = () => apply(input.checked);
		label.append(input, ' ' + text + ' ');
		section.append(label, document.createElement('br'));
	};
	const glass = group('Glass weight threshold');
	const weight = document.createElement('input');
	weight.type = 'number';
	weight.min = '.01';
	weight.step = '.01';
	weight.required = true;
	weight.value = draft.glassWeight;
	weight.setAttribute('aria-label', 'Minimum landing weight');
	glass.append(weight);
	myLevel[1].forEach((row,y) => row.forEach((tile,x) => {
		if (tile !== BATCH3_GATE) return;
		const key = x + ',' + y;
		const selection = group('Gate in column ' + (x + 1) + ', row ' + (y + 1));
		draft.gates[key] ??= [];
		for (const [id,name] of names.entries()) if (charD[id]?.[7] && isContestantId(id) && !isBug({id})) {
			checkbox(selection, name, draft.gates[key].includes(id), checked => {
				draft.gates[key] = draft.gates[key].filter(value => value !== id);
				if (checked) draft.gates[key].push(id);
			});
		}
	}));
	for (const id of placedDialogueIds(myLevel[1]).filter(Boolean)) {
		const section = group('D' + id + ' recruits');
		draft.dialogues[id] ??= {lines:[],recruits:[]};
		myLevelChars[1].forEach(([idOfCharacter,,,role],index) => {
			if (role !== 9) return;
			const sequence = draft.dialogues[id];
			checkbox(section, names[idOfCharacter] + ' #' + (index + 1), sequence.recruits.includes(index), checked => {
				sequence.recruits = sequence.recruits.filter(value => value !== index);
				if (checked) sequence.recruits.push(index);
			});
		});
	}
	const sticky = group('Sticky coating (column, row, starting at 1)');
	const coordinates = document.createElement('input');
	coordinates.setAttribute('aria-label', 'Sticky coating coordinates, separated by spaces');
	coordinates.value = draft.coatings.map(key => key.split(',').map(v => Number(v) + 1).join(',')).join(' ');
	sticky.append(coordinates);
	form.onsubmit = event => {
		event.preventDefault();
		setUndo();
		draft.glassWeight = weight.valueAsNumber;
		draft.coatings = [...new Set(coordinates.value.trim().split(/\s+/).flatMap(entry => {
			if (!/^\d+,\d+$/.test(entry)) return [];
			const [x,y] = entry.split(',').map(value => Number(value) - 1);
			const tile = myLevel[1][y]?.[x];
			return tile !== undefined && solidTile(tile) ? [x + ',' + y] : [];
		}))];
		editorBatch3[1] = draft;
		myLevelDialogue[1] = dialogueLinesForEditor();
		generateDialogueTextBoxes();
		updateLCtiles();
		dialog.close();
	};
	form.querySelector('[data-cancel]').onclick = () => dialog.close();
	deselectAllTextBoxes();
	editingTextBox = false;
	showGameDialog(dialog);
}

function remapDialogueCast(transform) {
	for (const lines of [editorLegacyDialogue, ...Object.values(editorBatch3[1].dialogues).map(seq => seq.lines)]) {
		for (let i = lines.length - 1; i >= 0; i--) {
			if (lines[i].char >= 50) continue;
			const slot = transform(lines[i].char);
			if (slot < 0) lines.splice(i, 1);
			else lines[i].char = slot;
		}
	}
	for (const sequence of Object.values(editorBatch3[1].dialogues))
		sequence.recruits = sequence.recruits.map(transform).filter(slot => slot >= 0);
	generateDialogueTextBoxes();
}

function shiftBatch3Tiles(axis, edge, amount) {
	const config = editorBatch3[1];
	const move = key => {
		const cell = key.split(',').map(Number);
		const index = axis === 'x' ? 0 : 1;
		if (cell[index] === edge && amount < 0) return null;
		if (cell[index] >= edge) cell[index] += amount;
		return cell.join(',');
	};
	config.gates = Object.fromEntries(Object.entries(config.gates).flatMap(([key, gate]) => {
		const moved = move(key);
		return moved ? [[moved, gate]] : [];
	}));
	config.coatings = config.coatings.map(move).filter(Boolean);
}
