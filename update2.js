// The editor reserves stable IDs for these entities. Physics values marked
// provisional in the design live here so they can be tuned without changing saves.
const DORA = 15;
const BOTTLE = 16;
const BOMBY = 17;
const BELL = 19;
const BLACK_HOLE = 22;
const TEARDROP = 23;
const STAPY = 24;
const FOLDY = 25;
const METAL_BOX = 38;
const SPIKE_WALL = 55;
const GLASS_CRATE = 57;
const ICE_BLOCK = 58;
const BREAKABLE_GROUND = 142;
const BLACK_HOLE_GROUND = 143;
const UPDATE2_ENTITY_FORMAT = '|entities:2|';

// Update 2 used 55 for the crate and 56 for ice. Original Spike Walls were
// moving hazards. The format marker disambiguates new uses of either role.
function resolveUpdate2EntityId(id, state, metadata) {
	if (metadata.includes(UPDATE2_ENTITY_FORMAT)) return id;
	if (id === 56) return ICE_BLOCK;
	if (id === SPIKE_WALL && state !== 3 && state !== 4) return GLASS_CRATE;
	return id;
}

const UPDATE2_ENTITIES = new Map([
	[15, {name:'Dora', width:1, height:2.5, weight:0.32, speed:1.8, jump:2, color:'#be8e64'}],
	[16, {name:'Bottle', width:2, height:3, weight:0.12, speed:1, jump:2.5, color:'#a5d9de'}],
	[17, {name:'Bomby', width:3, height:3, weight:0.9, speed:0.8, jump:2, color:'#414854'}],
	[18, {name:'Grassy', width:1.5, height:1.5, weight:0.10, speed:1.2, jump:3, color:'#82bb52'}],
	[19, {name:'Bell', width:2, height:2, weight:0.38, speed:1, arms:false, color:'#d7ce85'}],
	[20, {name:'Coiny', width:2, height:2, weight:0.36, speed:1.2, jump:2.5, color:'#cb874f'}],
	[21, {name:'Pin', width:2, height:2, weight:0.36, speed:1, jump:2.5, color:'#dc6475'}],
	[22, {name:'Black Hole', width:3, height:3, weight:9, speed:0.7, color:'#504482'}],
	[23, {name:'Teardrop', width:2, height:2, weight:0.3, speed:1.2, jump:2.5, color:'#4992cb'}],
	[24, {name:'Stapy', width:3, height:2.5, weight:1.1, speed:0.8, jump:3, color:'#a65f55'}],
	[25, {name:'Foldy', width:2, height:2, weight:0.06, speed:1.1, arms:false, color:'#a3ce7c'}],
	[GLASS_CRATE, {name:'Glass Crate', width:1.5, height:1.5, weight:0.22, color:'#bff4ff', object:true}],
	[ICE_BLOCK, {name:'Frozen Metal Box', object:true}],
]);
const UPDATE2_TUNING = {
	glassDrop: 5,
	iceMeltSeconds: 3,
	bombyIgnitionSeconds: 0.5,
	blackHolePull: 0.22,
	blackHolePreservesPlates: true,
	blackHoleBlockName: 'Black Ground Block',
	blackHoleBlockResistsBomby: false,
	bottleFullWeight: 0.48,
};

function initializeUpdate2Entities() {
	for (const [id, spec] of UPDATE2_ENTITIES) {
		names[id] = spec.name;
		if (id === ICE_BLOCK) {
			charD[id] = charD[METAL_BOX].slice();
			continue;
		}
		const h = spec.height * TILE_SIZE;
		const w = spec.width * TILE_SIZE;
		charD[id] = [w / 2, h, spec.weight, Math.min(h, 31), id === BOTTLE ? charD[2][4] : 0.8, false, 1.7, 1,
			!spec.object && spec.arms !== false, spec.object ? 6 : 10];
		const portraitScale = Math.min(1, 30 / Math.max(w, h));
		charModels[id] = {
			defaultExpr:0, mouthType:0,
			charimgmat:{a:portraitScale,b:0,c:0,d:portraitScale,tx:0,ty:0},
			burstmat:{a:1,b:0,c:0,d:1,tx:0,ty:-h/2},
		};
	}
}

// Face anchors are measured within each uploaded costume, independently of its hitbox.
const UPDATE2_FACE_ANCHORS = new Map([
	[DORA, [.43, .35]],
	[BOTTLE, [.52, .56]],
	[BOMBY, [.37, .66, '#fff']],
	[18, [.56, .72]],
	[BELL, [.50, .62]],
	[20, [.47, .50]],
	[21, [.50, .70]],
	[TEARDROP, [.58, .68]],
	[STAPY, [.44, .38]],
	[FOLDY, [.53, .55]],
]);
const update2Costumes = new Map();

async function makeUpdate2Sprite(id) {
	const spec = UPDATE2_ENTITIES.get(id);
	const [halfWidth, height] = charD[id];
	const canvas = document.createElement('canvas');
	canvas.width = Math.ceil(halfWidth * 2 * scaleFactor);
	canvas.height = Math.ceil(height * scaleFactor);
	const context = canvas.getContext('2d');
	context.setTransform(canvas.width / (halfWidth * 2), 0, 0, canvas.height / height, canvas.width / 2, canvas.height);
	if (!spec.object) {
		try {
			const filename = spec.name.toLowerCase().replaceAll(' ', '-');
			const image = await loadCharacterReference('update2/' + filename + '.svg');
			update2Costumes.set(id, image);
			drawUpdate2Costume(context, {id, w: halfWidth, h: height}, 0, false);
			return canvas;
		} catch (error) {
			update2Costumes.delete(id);
			console.warn('Could not load the costume for ' + spec.name, error);
		}
	}
	context.lineWidth = 2;
	context.strokeStyle = '#28313a';
	context.fillStyle = spec.color;
	context.beginPath();
	context.roundRect(-halfWidth + 2, -height + 2, (halfWidth - 2) * 2, height - 4, 4);
	if (id === GLASS_CRATE || id === BOTTLE) context.globalAlpha = .48;
	context.fill();
	context.globalAlpha = 1;
	context.stroke();
	if (spec.object) {
		context.strokeStyle = '#e7fcff';
		context.beginPath();
		context.moveTo(-halfWidth * .62, -height * .55);
		context.lineTo(-halfWidth * .12, -height * .82);
		context.moveTo(halfWidth * .12, -height * .65);
		context.lineTo(halfWidth * .54, -height * .82);
		context.stroke();
	}
	return canvas;
}

function drawUpdate2Face(context, entity, anchor, width, height, top, tick, active, speaking, carried) {
	const [faceX, faceY, ink = '#20212a'] = anchor;
	const blink = active && (tick + entity.id * 17) % 124 >= 119;
	const open = active && speaking && entity.id !== TEARDROP && tick % 8 < 4;
	const concerned = carried || entity.expr === 1 || entity.fuseUntil || (entity.deathTimer ?? 200) < 30;
	context.save();
	context.translate((faceX - .5) * width, top + height * faceY);
	if (entity.id === DORA) {
		// Dora already has a face and limbs in the costume. Repaint only the part being animated.
		if (blink) {
			context.fillStyle = '#fff';
			context.fillRect(-width * .151, -height * .106, width * .31, height * .17);
			context.fillStyle = '#999';
			context.fillRect(-width * .123, -height * .014, width * .08, height * .018);
			context.fillRect(width * .056, -height * .014, width * .08, height * .018);
		}
		if (open) {
			context.fillStyle = '#fff';
			context.fillRect(-width * .104, height * .068, width * .28, height * .081);
			context.fillStyle = '#999';
			context.beginPath();
			context.ellipse(width * .035, height * .11, width * .08, height * .031, 0, 0, Math.PI * 2);
			context.fill();
		}
		context.restore();
		return;
	}
	const size = Math.min(width, height) * (entity.id === STAPY ? .20 : .28);
	context.fillStyle = context.strokeStyle = ink;
	for (const side of [-1, 1]) {
		context.beginPath();
		context.ellipse(side * size * .32, -size * .13, size * .095, size * (blink ? .037 : .174), 0, 0, Math.PI * 2);
		context.fill();
	}
	context.beginPath();
	if (open) {
		context.ellipse(0, size * .30, size * .25, size * .16, 0, 0, Math.PI * 2);
		context.fill();
	} else {
		context.lineCap = 'round';
		context.lineWidth = size * .10;
		context.moveTo(-size * .22, size * .28);
		context.quadraticCurveTo(0, size * (concerned ? .08 : .55), size * .22, size * .28);
		context.stroke();
	}
	context.restore();
}

function drawUpdate2Costume(context, entity, tick, active, speaking = false, carried = false) {
	const {id, w, h} = entity;
	const image = update2Costumes.get(id);
	const builtInLimbs = id === DORA;
	const hasLegs = !builtInLimbs && id !== BELL && id !== BLACK_HOLE && id !== STAPY;
	const hasArms = !builtInLimbs && id !== BLACK_HOLE && UPDATE2_ENTITIES.get(id).arms !== false;
	const walking = active && !carried && entity.onob && Math.abs(entity.vx) > .22;
	const stride = walking ? Math.sin(tick * .46) : 0;
	const movingInAir = active && !carried && !entity.onob && Math.abs(entity.vx) + Math.abs(entity.vy) > .22;
	const movement = active && !carried && Math.abs(entity.vx) > .22 ? Math.sign(entity.vx) : 0;
	const facing = movement || (!carried && entity.costumeFacing) || (entity.dire > 0 && entity.dire <= 2 ? -1 : 1);
	if (movement) entity.costumeFacing = movement;
	const direction = facing * (id === DORA || id === STAPY ? -1 : 1);
	const legLength = hasLegs ? h * .18 : 0;
	const fitToHitbox = id === DORA || id === 18;
	const bodyHeight = h - legLength;
	const scale = Math.min(w * (hasArms ? 1.64 : 1.96) / image.naturalWidth, bodyHeight / image.naturalHeight);
	const width = fitToHitbox ? w * 2 : image.naturalWidth * scale;
	const height = fitToHitbox || id === TEARDROP ? bodyHeight : image.naturalHeight * scale;
	const bottom = -legLength - Math.abs(stride) * h * .038;
	const top = bottom - height;
	const armY = top + height * (id === STAPY ? .73 : .63);
	const cargo = active && entity.carry ? char[entity.carryObject] : null;

	context.save();
	context.scale(direction, 1);
	if ((builtInLimbs && !cargo) || id === STAPY || id === BLACK_HOLE) {
		context.rotate(stride * (builtInLimbs ? .071 : .042) + (movingInAir && entity.vx ? .055 : 0));
	}
	context.strokeStyle = '#20212a';
	context.lineWidth = id === 21 ? h * .027 : Math.max(.65, Math.min(w * .14, h * .038));
	context.lineCap = context.lineJoin = 'round';

	for (const side of [-1, 1]) {
		if (hasLegs) {
			const hipX = side * width * .19;
			const step = movingInAir || carried ? side * .42 : stride * side;
			const footY = -Math.max(0, step) * legLength * .65;
			const footX = hipX + step * legLength * .70;
			context.beginPath();
			context.moveTo(hipX, bottom - height * .05);
			context.lineTo(footX, footY - context.lineWidth / 2);
			context.lineTo(footX + legLength * .27, footY - context.lineWidth / 2);
			context.stroke();
		}
		if (hasArms) {
			const shoulder = side * width * .37;
			const reachX = direction * ((cargo?.x ?? entity.x) - entity.x);
			const reachY = (cargo?.y ?? entity.y) - entity.y - (cargo?.h ?? 0) * .40;
			const handX = cargo ? Math.max(-w * 1.12, Math.min(w * 1.12, reachX)) + side * w * .10
				: side * (width * .5 + w * .11) - stride * w * .13 * side;
			const handY = cargo ? Math.max(-h * .94, Math.min(-h * .23, reachY))
				: armY + h * (.13 + stride * .08 * side);
			context.beginPath();
			context.moveTo(shoulder, armY);
			context.quadraticCurveTo(shoulder * 1.28, handY + h * .06, handX, handY);
			context.stroke();
		}
	}

	context.drawImage(image, -width / 2, top, width, height);
	if (entity.filled && id === BOTTLE) {
		context.fillStyle = '#298bc488';
		context.beginPath();
		context.roundRect(-width * .42, top + height * .58, width * .84, height * .37, width * .08);
		context.fill();
	}
	const face = UPDATE2_FACE_ANCHORS.get(id);
	if (face) drawUpdate2Face(context, entity, face, width, height, top, tick, active, speaking, carried);
	context.restore();
}

function drawUpdate2Entity(context, entity, index) {
	if (entity.id === ICE_BLOCK) {
		const [dx, dy, width, height] = svgCharsVB[entity.id];
		context.drawImage(svgChars[entity.id], entity.x + dx, entity.y + dy, width, height);
		return;
	}
	if (entity.id === BELL && entity.rope?.length) {
		context.beginPath();
		context.moveTo(...entity.rope[0]);
		for (const point of entity.rope.slice(1)) context.lineTo(...point);
		context.strokeStyle = '#2f2b37';
		context.lineJoin = 'round';
		context.lineWidth = TILE_SIZE * 0.1;
		context.stroke();
	}
	if (update2Costumes.has(entity.id)) {
		context.save();
		context.translate(entity.x, entity.y);
		const speaking = cutScene === 1 && cLevelDialogueChar[cutSceneLine] === index;
		drawUpdate2Costume(context, entity, speaking ? _frameCount : levelTimer, !entity.frozen, speaking, ifCarried(index));
		context.restore();
	} else {
		context.drawImage(svgChars[entity.id], entity.x - entity.w, entity.y - entity.h, entity.w * 2, entity.h);
	}
	if (entity.splashUntil > levelTimer || entity.blastUntil > levelTimer) {
		const blast = entity.blastUntil > levelTimer;
		const remaining = (blast ? entity.blastUntil : entity.splashUntil) - levelTimer;
		context.save();
		context.globalAlpha *= Math.min(1, remaining / 10);
		context.strokeStyle = blast ? '#ffc148' : '#68d4f6';
		context.lineWidth = 2;
		context.beginPath();
		context.arc(entity.x, entity.y - entity.h / 2, TILE_SIZE * 2 * (blast ? 1 : .75) - remaining * 2, 0, 2 * Math.PI);
		context.stroke();
		context.restore();
	}
	if (entity.fuseUntil) {
		context.fillStyle = '#ff9735';
		context.beginPath();
		context.arc(entity.x + 8, entity.y - entity.h + 5, 5, 0, Math.PI * 2);
		context.fill();
	}
}

function inLiquid(entity, tile) {
	return forOverlappingTiles(entity.x, entity.y, entity.w, entity.h, id => id === tile);
}

function isLava(tile) {
	return tile === 103;
}

function movesFreely(entity) {
	return (entity.id === BELL || entity.id === BLACK_HOLE) && !entity.frozen;
}

function changeBottleFill(index) {
	const entity = char[index];
	const inWater = forOverlappingTiles(entity.x, entity.y + 0.02, entity.w, entity.h, tile => tile === 130);
	if (!entity.filled && !inWater) return false;
	entity.filled = !entity.filled;
	if (entity.filled && entity.submerged === 1) {
		entity.submerged = 0;
		submerge(index);
		entity.onob = false;
	}
	const weight = entity.filled ? UPDATE2_TUNING.bottleFullWeight : UPDATE2_ENTITIES.get(BOTTLE).weight;
	const delta = weight - entity.weight;
	entity.weight = weight;
	entity.weight2 += delta;
	rippleWeight(index, Math.abs(delta), Math.sign(delta));
	if (ifCarried(index)) {
		const carrier = entity.carriedBy;
		char[carrier].weight2 += delta;
		rippleWeight(carrier, Math.abs(delta), Math.sign(delta));
	}
	if (!entity.filled) {
		if (entity.submerged >= 2 && entity.weight2 < 0) {
			if (entity.standingOn >= 0) fallOff(index);
			entity.onob = false;
		}
		entity.splashUntil = levelTimer + 15;
		for (const [i, bug] of char.entries()) {
			if (isIceBug(bug) && Math.abs(entity.x - bug.x) < TILE_SIZE * 2 &&
				Math.abs(entity.y - entity.h / 2 - (bug.y - bug.h / 2)) < TILE_SIZE * 2) freezeCharacter(i);
		}
	}
	return true;
}

function rebuildTerrainDrawing() {
	tileDepths = [[], [], [], []];
	getTileDepths();
	osctx1.clearRect(0, 0, levelWidth * TILE_SIZE, levelHeight * TILE_SIZE);
	osctx2.clearRect(0, 0, levelWidth * TILE_SIZE, levelHeight * TILE_SIZE);
	for (const row of tileShadows) for (const tile of row) tile.length = 0;
	for (const row of tileBorders) for (const tile of row) tile.length = 0;
	calculateShadowsAndBorders();
	drawStaticTiles();
}

function visitTileArea(left, top, right, bottom, visit) {
	for (let row = Math.max(0, Math.floor(top / TILE_SIZE)); row <= Math.min(levelHeight - 1, Math.floor((bottom - 0.001) / TILE_SIZE)); row++) {
		for (let col = Math.max(0, Math.floor(left / TILE_SIZE)); col <= Math.min(levelWidth - 1, Math.floor((right - 0.001) / TILE_SIZE)); col++) {
			visit(row, col);
		}
	}
}

function explodeBomby(index) {
	const entity = char[index];
	entity.fuseUntil = 0;
	entity.blastUntil = levelTimer + 18;
	let changed = false;
	visitTileArea(entity.x - 60, entity.y - entity.h / 2 - 60,
		entity.x + 60, entity.y - entity.h / 2 + 60, (row, col) => {
			const tile = thisLevel[row][col];
			if (tile === BLACK_HOLE_GROUND && UPDATE2_TUNING.blackHoleBlockResistsBomby) return;
			if (tile === BREAKABLE_GROUND || (solidTile(tile) && blockProperties[tile][12] === 0 && blockProperties[tile][11] === 0)) {
				thisLevel[row][col] = 0;
				changed = true;
			}
		});
	if (changed) rebuildTerrainDrawing();
	startDeath(index, true);
}

function removeTemporaryEntity(index) {
	const entity = char[index];
	if (ifCarried(index)) putDown(entity.carriedBy);
	putDown(index);
	while (entity.stoodOnBy.length) fallOff(entity.stoodOnBy.at(-1));
	fallOff(index);
	checkButton2(index, true);
	removeFromGate(entity);
	entity.charState = 0;
}

function updateNewEntityStatuses() {
	for (let i = 0; i < charCount; i++) {
		const entity = char[i];
		if (!UPDATE2_ENTITIES.has(entity.id) || entity.charState < 5 || entity.deathTimer < 30) continue;
		const vent = entity.heated > 0 || somewhereHeated(i);
		if (entity.id === ICE_BLOCK) {
			entity.meltTicks = vent ? (entity.meltTicks ?? 0) + 1 : 0;
			if (entity.meltTicks >= UPDATE2_TUNING.iceMeltSeconds * GAME_TICKS_PER_SECOND) {
				entity.id = METAL_BOX;
				entity.meltTicks = 0;
				entity.justChanged = 2;
			}
		} else if (entity.id === BOMBY) {
			const wet = inLiquid(entity, 130);
			if (wet) entity.fuseUntil = 0;
			entity.ignitionTicks = vent && !wet ? (entity.ignitionTicks ?? 0) + 1 : 0;
			if (!entity.fuseUntil && entity.ignitionTicks >= UPDATE2_TUNING.bombyIgnitionSeconds * GAME_TICKS_PER_SECOND)
				entity.fuseUntil = levelTimer + 5 * GAME_TICKS_PER_SECOND;
			if (entity.fuseUntil && levelTimer >= entity.fuseUntil) explodeBomby(i);
		}
		if (entity.id === DORA) entity.lavaSwimming = inLiquid(entity, 103);
		if (entity.id === BOTTLE && !ifCarried(i)) {
			const inWater = inLiquid(entity, 130);
			if (entity.submerged === 1 && !forOverlappingTiles(entity.x, entity.y + .05, entity.w, entity.h, tile => tile === 130))
				entity.submerged = 0;
			if (!entity.submerged && inWater) submerge(i);
			if (entity.submerged >= 2 && entity.weight2 < 0) {
				if (entity.standingOn >= 0) fallOff(i);
				entity.onob = false;
			}
		}
		if (entity.id === BOTTLE || entity.id === GLASS_CRATE) {
			if (entity.onob || entity.standingOn >= 0 || ifCarried(i) || (entity.id === BOTTLE && inLiquid(entity, 130))) {
				entity.fallPeak = entity.y;
			} else entity.fallPeak = Math.min(entity.fallPeak ?? entity.y, entity.y);
		}
	}
}

function handleFragileLanding(index, y) {
	const entity = char[index];
	const limit = entity.id === BOTTLE ? 5 : entity.id === GLASS_CRATE ? UPDATE2_TUNING.glassDrop : Infinity;
	if (y - (entity.fallPeak ?? y) < limit * TILE_SIZE) return;
	if (entity.id === BOTTLE) {
		if (!inLiquid(entity, 130)) startDeath(index);
	} else removeTemporaryEntity(index);
	entity.fallPeak = y;
}

function entityFits(x, y, w, h) {
	return x - w >= 0 && x + w <= levelWidth * TILE_SIZE && y - h >= 0 &&
		!forOverlappingTiles(x, y, w, h, solidTile);
}

function doraCarryHeight(dora) {
	return dora.h;
}

function canCarryUpdate2(carrierIndex, objectIndex) {
	const carrier = char[carrierIndex];
	if (carrier.id !== DORA) return true;
	const object = char[objectIndex];
	return entityFits(carrier.x, carrier.y - doraCarryHeight(carrier), object.w, object.h);
}

function steerDoraCargo(index) {
	const dora = char[index];
	if (!dora.carry) return;
	const cargo = char[dora.carryObject];
	const cargoY = dora.y - doraCarryHeight(dora);
	if (!entityFits(dora.x + dora.vx, cargoY, cargo.w, cargo.h)) dora.vx = 0;
	if (!entityFits(dora.x + dora.vx, cargoY + dora.vy, cargo.w, cargo.h)) dora.vy = 0;
}

function blackHoleBlocked(tile) {
	return tile === BLACK_HOLE_GROUND;
}

function moveBlackHole(index) {
	const hole = char[index];
	const fits = (x, y) => !forOverlappingTiles(x, y, hole.w, hole.h, blackHoleBlocked);
	const goalX = Math.max(hole.w, Math.min(levelWidth * TILE_SIZE - hole.w, hole.x + hole.vx));
	const goalY = Math.max(hole.h, Math.min(levelHeight * TILE_SIZE, hole.y + hole.vy));
	const x = fits(goalX, hole.y) ? goalX : hole.x;
	const y = fits(x, goalY) ? goalY : hole.y;
	hole.vx = x - hole.x;
	hole.vy = y - hole.y;
	let changed = false;
	visitTileArea(x - hole.w, y - hole.h, x + hole.w, y, (row, col) => {
		const tile = thisLevel[row][col];
		const props = blockProperties[tile];
		if (blackHoleBlocked(tile) || props[14] || (props[11] >= 13 && UPDATE2_TUNING.blackHolePreservesPlates)) return;
		if (props.slice(0, 4).some(Boolean) && tileOverlapsY(tile, row, y - hole.h, y)) {
			thisLevel[row][col] = 0;
			changed = true;
		}
	});
	if (changed) rebuildTerrainDrawing();
}

function updateBlackHoleAttraction() {
	for (let index = 0; index < charCount; index++) {
		const hole = char[index];
		if (hole.id !== BLACK_HOLE || hole.charState < 7 || hole.frozen || hole.deathTimer < 30) continue;
		const centerY = hole.y - hole.h / 2;
		for (let i = 0; i < charCount; i++) {
			const other = char[i];
			if (other.charState < 7 || other.deathTimer < 30 || other.id === DAVID || other.id === BLACK_HOLE ||
				(hole.carry && hole.carryObject === i)) continue;
			const dx = hole.x - other.x;
			const dy = centerY - (other.y - other.h / 2);
			const gap = Math.hypot(dx, dy);
			if (gap > 2 * TILE_SIZE + hole.w) continue;
			const contactX = Math.max(0, Math.abs(dx) - other.w);
			const contactY = Math.max(0, Math.abs(dy) - other.h / 2);
			if (Math.hypot(contactX / hole.w, contactY / (hole.h / 2)) < 1) {
				startDeath(i);
				continue;
			}
			const pull = UPDATE2_TUNING.blackHolePull / Math.max(.25, Math.sqrt(Math.abs(other.weight2)));
			other.vx += dx / gap * pull;
			if (!other.onob || dy < -TILE_SIZE / 3) other.vy += dy / gap * pull;
			if (other.onob && other.vy < -.65) {
				if (other.standingOn >= 0) fallOff(i);
				other.onob = false;
			}
		}
	}
}

function ropeSegmentClear(ax, ay, bx, by) {
	const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / 2);
	for (let step = 0; step <= steps; step++) {
		const progress = step / Math.max(1, steps);
		const x = inter(ax, bx, progress);
		const y = inter(ay, by, progress);
		if (y < 0) continue;
		if (forOverlappingTiles(x, y + 1.5, 1.5, 3, solidTile)) return false;
	}
	return true;
}

function ropePathClear(points) {
	return points.every((point, i) => i === 0 || ropeSegmentClear(...points[i - 1], ...point));
}

// Remove only straightenable bends in sequence. A blocked segment never
// triggers a new route around the opposite side during ordinary movement.
function shortenBellRope(points) {
	for (let i = 1; i < points.length - 1;) {
		if (ropeSegmentClear(...points[i - 1], ...points[i + 1])) points.splice(i, 1);
		else i++;
	}
	return points;
}

function bellRope(x, bodyTop, previous) {
	const anchor = [x, -2 * TILE_SIZE];
	const end = [x, bodyTop];
	if (previous?.length) {
		const path = [anchor, ...previous, end];
		return ropePathClear(path) ? shortenBellRope(path) : null;
	}
	if (ropeSegmentClear(...anchor, ...end)) return [anchor, end];
	// Find the first path at spawn or after terrain closes across the rope.
	const cell = TILE_SIZE / 4;
	const start = [Math.round(x / cell), Math.round(bodyTop / cell)];
	const queue = [{point: end, parent: -1, col: start[0], row: start[1]}];
	const seen = new Set([start.join(',')]);
	for (let i = 0; i < queue.length && i < 6000; i++) {
		const node = queue[i];
		if (ropeSegmentClear(...node.point, ...anchor)) {
			const points = [anchor, node.point];
			for (let parent = node.parent; parent >= 0; parent = queue[parent].parent) points.push(queue[parent].point);
			return shortenBellRope(points);
		}
		for (const [dx, dy] of cardinal) {
			const col = node.col + dx;
			const row = node.row + dy;
			const key = col + ',' + row;
			const point = [col * cell, row * cell];
			if (col < 1 || col >= levelWidth * 4 || row < -1 || row > levelHeight * 4 ||
				seen.has(key) || !ropeSegmentClear(...node.point, ...point)) continue;
			seen.add(key);
			queue.push({point, parent: i, col, row});
		}
	}
	return null;
}

function moveBell(entity) {
	const existing = entity.rope;
	const previous = existing && ropePathClear(existing) ? existing : bellRope(entity.x, entity.y - entity.h);
	// A switch can close over a string. Keep the existing obstruction behavior
	// and wait for an open route when no continuous replacement is possible.
	if (!previous) {
		entity.rope = null;
		entity.vx = entity.vy = 0;
		return;
	}
	const goalX = entity.x + entity.vx;
	const goalY = entity.y + entity.vy;
	for (const [x, y] of [[goalX, goalY], [goalX, entity.y], [entity.x, goalY]]) {
		if (!entityFits(x, y, entity.w, entity.h)) continue;
		const rope = bellRope(x, y - entity.h, previous);
		if (!rope) continue;
		entity.rope = rope;
		entity.vx = x - entity.x;
		entity.vy = y - entity.y;
		return;
	}
	entity.rope = previous;
	entity.vx = entity.vy = 0;
}

function ropePointAt(rope, distance) {
	for (let i = rope.length - 1; i >= 1; i--) {
		const [x, y] = rope[i];
		const [ax, ay] = rope[i - 1];
		const length = Math.hypot(ax - x, ay - y);
		if (length && distance <= length) return [inter(x, ax, distance / length), inter(y, ay, distance / length)];
		distance -= length;
	}
	return rope[0];
}

function grabBellString(index) {
	const entity = char[index];
	if (entity.carry || entity.frozen || entity.id === BELL || entity.id === BLACK_HOLE) return false;
	for (const bell of char) {
		if (bell.id !== BELL || bell.charState < 7 || bell.deathTimer < 30 || !near(index, char.indexOf(bell))) continue;
		const rope = bell.rope ?? bellRope(bell.x, bell.y - bell.h);
		if (!rope) continue;
		const distance = 0;
		const [x, y] = ropePointAt(rope, distance);
		if (!entityFits(x, y + entity.h * 0.55, entity.w, entity.h)) continue;
		fallOff(index);
		entity.ropeClimb = {bell, distance};
		entity.x = x;
		entity.y = y + entity.h * .55;
		entity.px = entity.x;
		entity.py = entity.y;
		return true;
	}
	return false;
}

function moveRopeClimber(entity, selected) {
	const climb = entity.ropeClimb;
	const rope = climb.bell.rope;
	entity.vx = entity.vy = 0;
	if (entity.frozen || !rope || climb.bell.charState < 7 || climb.bell.deathTimer < 30 ||
		(selected && _keysDown[32])) {
		entity.ropeClimb = null;
		return;
	}
	const sideways = selected ? Number(_keysDown[39]) - Number(_keysDown[37]) : 0;
	const motion = selected ? Number(_keysDown[38]) - Number(_keysDown[40]) : 0;
	const targetDistance = Math.max(0, climb.distance + motion * power * 3);
	const [x, handY] = ropePointAt(rope, targetDistance);
	const y = handY + entity.h * .55;
	if (sideways && entityFits(entity.x + sideways * power * 3, entity.y, entity.w, entity.h)) {
		entity.ropeClimb = null;
		entity.vx = sideways * power * 3;
	} else if (entityFits(x, y, entity.w, entity.h)) {
		climb.distance = targetDistance;
		entity.vx = x - entity.x;
		entity.vy = y - entity.y;
	} else {
		const [currentX, currentHand] = ropePointAt(rope, climb.distance);
		if (!entityFits(currentX, currentHand + entity.h * .55, entity.w, entity.h)) entity.ropeClimb = null;
	}
}

function moveUpdate2Entity(index) {
	const entity = char[index];
	if (entity.deathTimer < 30 || entity.frozen || ifCarried(index)) return;
	const selected = index === control && !recover && cutScene !== 1 && cutScene !== 2;
	if (entity.ropeClimb) {
		moveRopeClimber(entity, selected);
		return;
	}
	if (movesFreely(entity)) {
		entity.onob = false;
		if (entity.standingOn >= 0) fallOff(index);
		const speed = 4 * power * UPDATE2_ENTITIES.get(entity.id).speed;
		if (entity.charState !== ENEMY_STATE) {
			entity.vx = selected ? (Number(_keysDown[39]) - Number(_keysDown[37])) * speed : 0;
			entity.vy = selected ? (Number(_keysDown[40]) - Number(_keysDown[38])) * speed : 0;
		}
		if (entity.id === BELL) moveBell(entity);
		else moveBlackHole(index);
		if (entity.vx) entity.dire = entity.vx < 0 ? 1 : 3;
	} else if (entity.id === DORA) {
		if (entity.lavaSwimming) {
			entity.onob = false;
			entity.vx *= 0.9;
			if (entity.charState !== ENEMY_STATE) {
				entity.vy = selected ? (Number(_keysDown[40]) - Number(_keysDown[38] || _keysDown[32])) * 2.4 : 0;
			}
		}
		steerDoraCargo(index);
	} else if (entity.id === FOLDY && !entity.onob && entity.vy > 2.2) entity.vy = 2.2;
}

function updateTeardropSize(entity, size) {
	const width = size * TILE_SIZE;
	entity.w = width / 2;
	entity.h = width;
	entity.h2 = Math.min(width, 31);
	entity.justChanged = 2;
}

function teardropParts(entity) {
	const group = entity.dropGroup ?? entity;
	return char.filter(part => part.id === TEARDROP && part.charState === 10 && part.deathTimer >= 30 &&
		(part.dropGroup ?? part) === group);
}

function appendTeardropPart(entity, x, y) {
	const data = charD[TEARDROP];
	const part = new Character(TEARDROP,x,y,x,y,10,data[0],data[1],data[2],data[2],data[3],data[4],data[6],data[8],0);
	part.dropGroup = entity.dropGroup ?? entity;
	const reusable = char.findIndex(other => other.id === TEARDROP && other.charState === 0 && other.dropGroup === part.dropGroup);
	if (reusable >= 0) {
		char[reusable] = part;
		charCount2++;
		return part;
	}
	const oldCount = charCount;
	const formerControl = charDepths[oldCount * 2];
	const formerCarried = charDepths[oldCount * 2 + 1];
	char.push(part);
	charCount++;
	charCount2++;
	charDepths[oldCount * 2] = oldCount;
	charDepths[oldCount * 2 + 1] = -1;
	charDepths[charCount * 2] = formerControl;
	charDepths[charCount * 2 + 1] = formerCarried;
	doorLightFade.push(0);
	doorLightFadeDire.push(0);
	return part;
}

function splitTeardrop(index) {
	const entity = char[index];
	const parts = teardropParts(entity);
	const group = entity.dropGroup ?? entity;
	const occupied = char.filter(part => part.id === TEARDROP && part.charState > 0 &&
		(part.dropGroup ?? part) === group).length;
	if (occupied >= 3 || parts.length !== occupied || entity.carry || ifCarried(index)) return false;
	const size = parts.length === 1 ? 1.5 : 0.5;
	const width = size * TILE_SIZE;
	const position = [-1, 1].map(side => entity.x + side * (width + 2))
		.find(x => entityFits(x, entity.y, width / 2, width));
	if (position === undefined || !entityFits(entity.x, entity.y, width / 2, width)) return false;
	const newPart = appendTeardropPart(entity, position, entity.y);
	for (const part of [...parts, newPart]) {
		updateTeardropSize(part, size);
		part.mergeReady = levelTimer + 18;
	}
	newPart.vx = Math.sign(position - entity.x) * power;
	return true;
}

function mergeTeardrops() {
	for (let i = 0; i < charCount; i++) {
		const a = char[i];
		if (a.id !== TEARDROP || a.charState !== 10 || a.deathTimer < 30 || !a.mergeReady || levelTimer < a.mergeReady) continue;
		const parts = teardropParts(a);
		if (parts.length < 2) continue;
		for (const b of parts) {
			const j = char.indexOf(b);
			if (j <= i || levelTimer < b.mergeReady || Math.abs(a.x - b.x) >= a.w + b.w ||
				a.y <= b.y - b.h || b.y <= a.y - a.h) continue;
			const keep = j === control ? b : a;
			const remove = keep === a ? j : i;
			if (keep.carry || ifCarried(char.indexOf(keep))) continue;
			const size = parts.length === 3 ? 1.5 : 2;
			const width = size * TILE_SIZE;
			if (!entityFits(keep.x, keep.y, width / 2, width)) continue;
			updateTeardropSize(keep, size);
			keep.mergeReady = levelTimer + 10;
			removeTemporaryEntity(remove);
			charCount2--;
			break;
		}
	}
}

function activateUpdate2Ability(index) {
	const entity = char[index];
	if (!entity || entity.frozen || entity.charState !== 10 || entity.deathTimer < 30) return false;
	if (entity.id === BOTTLE) return changeBottleFill(index);
	if (entity.id === BOMBY && !entity.fuseUntil && !inLiquid(entity, 130)) {
		entity.fuseUntil = levelTimer + 5 * GAME_TICKS_PER_SECOND;
		return true;
	}
	if (entity.id === TEARDROP) return splitTeardrop(index);
	return false;
}
