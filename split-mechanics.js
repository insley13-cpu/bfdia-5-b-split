// These timers count gameplay ticks, so pausing never consumes an ability or status timer.
const GAME_TICKS_PER_SECOND = 60;
const TILE_SIZE = 30;
const HALF_TILE_SIZE = TILE_SIZE / 2;
const FIRST_HALF_BLOCK = 136;
const HALF_BLOCKS = [
	{base: 1, offset: 0, name: 'Red Ground Block (Top Half)'},
	{base: 1, offset: HALF_TILE_SIZE, name: 'Red Ground Block (Bottom Half)'},
	{base: 10, offset: 0, name: 'Green Ground Block (Top Half)'},
	{base: 10, offset: HALF_TILE_SIZE, name: 'Green Ground Block (Bottom Half)'},
	{base: 73, offset: 0, name: 'Purple Ground Block (Top Half)'},
	{base: 73, offset: HALF_TILE_SIZE, name: 'Purple Ground Block (Bottom Half)'},
];
const DAVID = 10;
const ENEMY_STATE = 7;
const FIRST_BUG = 11;
const LAST_BUG = 14;
const ROBOTY_PLATFORM_HEIGHT = 75;
const ROBOTY_NECK_HALF_WIDTH = 16;
const ROBOTY_HEAD_TOP = 102;
const ROBOTY_ANTENNA_HALF_WIDTH = 1.25;
const ROBOTY_HEAT_TICKS = 8 * GAME_TICKS_PER_SECOND;


function isBug(entity) {
	return entity.id >= FIRST_BUG && entity.id <= LAST_BUG;
}

function isEnemy(entity) {
	// Older level files used NPC for bugs before the Enemy option was added.
	return entity.charState === ENEMY_STATE || (isBug(entity) && entity.charState === 8);
}

function isIceBug(entity) {
	return isBug(entity) && entity.id >= FIRST_BUG + 2;
}

function isSpecialPlatform(entity) {
	return entity.frozen || isRobotyPlatform(entity);
}

function isRobotyPlatform(entity) {
	return entity.id === ROBOTY && !entity.frozen && entity.charState >= 7 && entity.deathTimer >= 30;
}

function robotySurfaceCovers(platform, rider, height, distance) {
	if (height === platform.h) return distance <= ROBOTY_ANTENNA_HALF_WIDTH;
	if (height === ROBOTY_HEAD_TOP) return distance <= ROBOTY_NECK_HALF_WIDTH;
	return distance > 0 && distance + rider.w > ROBOTY_NECK_HALF_WIDTH && distance - rider.w < platform.w;
}

function landOnRobotyPlatforms() {
	const platforms = char.filter(isRobotyPlatform);
	if (!platforms.length) return;

	for (let i = 0; i < charCount; i++) {
		const rider = char[i];
		if (rider.charState < 5 || rider.deathTimer < 30 || isRobotyPlatform(rider) ||
			ifCarried(i) || rider.standingOn >= 0) continue;

		let landing;
		for (const platform of platforms) {
			if (ifCarried(char.indexOf(platform))) continue;
			for (const height of [platform.h, ROBOTY_HEAD_TOP, ROBOTY_PLATFORM_HEIGHT]) {
				const from = rider.frameStartY - (platform.frameStartY - height);
				const to = rider.y - (platform.y - height);
				if (from > 0.01 || to < -0.01 || to <= from) continue;

				const time = Math.max(0, Math.min(1, -from / (to - from)));
				const relativeX = inter(rider.frameStartX - platform.frameStartX, rider.x - platform.x, time);
				const distance = Math.abs(relativeX);
				if (!robotySurfaceCovers(platform, rider, height, distance)) continue;
				const side = Math.sign(relativeX);
				const x = height === ROBOTY_PLATFORM_HEIGHT ?
					platform.x + side * Math.max(ROBOTY_NECK_HALF_WIDTH, side * (rider.x - platform.x)) : rider.x;
				const y = platform.y - height;
				if (forOverlappingTiles(x, y, rider.w, rider.h, solidTile)) continue;
				if (!landing || time < landing.time) landing = {platform, height, time, x, y};
			}
		}
		if (!landing) continue;
		const {platform, height, x, y} = landing;
		rider.x = x;
		rider.standingOn = char.indexOf(platform);
		rider.platformHeight = height;
		platform.stoodOnBy.push(i);
		land(i, y, platform.vy);
		rider.landTimer = 0;
		rippleWeight(i, rider.weight2, 1);
	}
}

function standingHeight(rider) {
	const platform = char[rider.standingOn];
	return isSpecialPlatform(platform) ? (rider.platformHeight ?? platform.h) : platform.h;
}

function characterMovePower(entity) {
	const spec = UPDATE2_ENTITIES.get(entity.id);
	if (entity.id === STAPY && entity.onob) return 0;
	if (spec) return power * (isWaterBarfBag(entity) ? 1.1 : spec.speed ?? 1);
	if (entity.id === ROBOTY) return power * 0.35;
	if (entity.id === DAVID) return power * 1.1;
	if (isBug(entity)) return power * 0.6;
	return power;
}

function characterJumpVelocity(entity) {
	const jump = isWaterBarfBag(entity) ? 3.5 : UPDATE2_ENTITIES.get(entity.id)?.jump;
	if (entity.id !== ROBOTY && entity.id !== FOLDY && jump === undefined) return -jumpPower;
	let height = TILE_SIZE * (jump ?? 0.1);
	if (entity.id === FOLDY) {
		const bubbleGravity = Math.sqrt(charD[5][2]);
		const peak = Math.floor(jumpPower / bubbleGravity);
		height = peak * jumpPower - bubbleGravity * peak * (peak + 1) / 2;
	}
	// Gravity is applied before moving. Compute the launch velocity for the
	// discrete apex at native weight so cargo still influences actual height.
	return jumpVelocityForHeight(height, entity.id === ROBOTY ? entity.weight2 : entity.weight);
}

function jumpVelocityForHeight(height, weight) {
	const gravity = Math.sqrt(weight);
	const ticks = Math.max(1, Math.ceil((Math.sqrt(1 + 8 * height / gravity) - 1) / 2));
	return -(height / ticks + gravity * (ticks + 1) / 2);
}


function removeFromGate(entity) {
	if (!entity.atEnd) return;
	doorLightFadeDire[charsAtEnd - 1] = -1;
	charsAtEnd--;
	entity.atEnd = false;
}

function freezeCharacter(index) {
	const entity = char[index];
	if (entity.frozen || entity.deathTimer < 30) return;
	putDown(index);
	removeFromGate(entity);
	entity.frozen = true;
	entity.thawedFromIce = false;
	entity.unfrozenState = entity.charState;
	entity.charState = 6;
	entity.vx = 0;
	entity.submerged = 0;
	entity.justChanged = 2;
	if (control === index) changeControl();
}

function thawCharacter(index) {
	const entity = char[index];
	if (ifCarried(index) && !isBug(entity)) putDown(entity.carriedBy);
	while (entity.stoodOnBy.length) fallOff(entity.stoodOnBy.at(-1));
	entity.frozen = false;
	entity.thawedFromIce = true;
	entity.charState = entity.unfrozenState;
	entity.justChanged = 2;
	if (control >= charCount && entity.charState === 10) {
		control = index;
		swapDepths(control, charCount * 2);
	}
}

function canRecoverCharacter(entity) {
	return entity.charState === 1 && (entity.pcharState >= 9 || (entity.pcharState === 8 && !isBug(entity)));
}

let jumpscareAudio;

function activateJumpscare(index) {
	const david = char[index];
	if (!david || david.id !== DAVID || david.charState !== 10 || david.deathTimer < 30 ||
		levelTimer < david.scareReadyAt) return false;
	david.scareReadyAt = levelTimer + 5 * GAME_TICKS_PER_SECOND;
	david.scareEndsAt = levelTimer + 30;
	david.justChanged = 2;
	for (const enemy of char) {
		if (!isBug(enemy) || !isEnemy(enemy) || enemy.deathTimer < 30) continue;
		if (Math.hypot(enemy.x - david.x, enemy.y - david.y) <= 3 * TILE_SIZE) {
			enemy.stunnedUntil = levelTimer + 2 * GAME_TICKS_PER_SECOND;
			enemy.vx = 0;
			enemy.bugPlan = null;
			enemy.nextPlanAt = enemy.stunnedUntil;
		}
	}
	jumpscareAudio ??= new Audio('data/david-distorted.mp3?v=2');
	jumpscareAudio.currentTime = 0;
	void jumpscareAudio.play().catch(() => {});
	return true;
}

function halfBlock(tile) {
	return HALF_BLOCKS[tile - FIRST_HALF_BLOCK];
}

function tileOverlapsY(tile, row, top, bottom) {
	const half = halfBlock(tile);
	if (!half) return true;
	const surface = row * TILE_SIZE + half.offset;
	return bottom > surface + 0.00001 && top < surface + HALF_TILE_SIZE - 0.00001;
}

function halfBlockSupports(entity) {
	const row = Math.floor((entity.y + 0.01) / TILE_SIZE);
	if (!thisLevel[row]) return false;
	const left = Math.max(0, Math.floor((entity.x - entity.w + 0.01) / TILE_SIZE));
	const right = Math.min(levelWidth - 1, Math.floor((entity.x + entity.w - 0.01) / TILE_SIZE));
	for (let col = left; col <= right; col++) {
		const half = halfBlock(thisLevel[row][col]);
		if (half && Math.abs(entity.y - (row * TILE_SIZE + half.offset)) < 0.01) return true;
	}
	return false;
}

// The original tile sweep only checks tile boundaries. Also test the exact
// surface of any cropped ground tile crossed by the entity's feet or head.
function halfBlockVerticalSurface(entity, direction, fromX = entity.px, toX = entity.x) {
	const height = direction < 0 ? entity.h : 0;
	const start = entity.py - height;
	const end = entity.y - height;
	const travel = end - start;
	if (travel * direction <= 0) return null;
	const firstRow = Math.max(0, Math.floor((Math.min(start, end) - 0.01) / TILE_SIZE));
	const lastRow = Math.min(levelHeight - 1, Math.floor(Math.max(start, end) / TILE_SIZE));
	const left = Math.max(0, Math.floor((Math.min(fromX, toX) - entity.w) / TILE_SIZE));
	const right = Math.min(levelWidth - 1, Math.floor((Math.max(fromX, toX) + entity.w) / TILE_SIZE));
	let firstContact = Infinity;
	let contact = null;
	for (let row = firstRow; row <= lastRow; row++) {
		for (let col = left; col <= right; col++) {
			const half = halfBlock(thisLevel[row][col]);
			if (!half) continue;
			const surface = row * TILE_SIZE + half.offset + (direction < 0 ? HALF_TILE_SIZE : 0);
			const time = (surface - start) / travel;
			if (time < 0 || time > 1 || time >= firstContact) continue;
			const x = fromX + (toX - fromX) * time;
			if (x + entity.w <= col * TILE_SIZE || x - entity.w >= (col + 1) * TILE_SIZE) continue;
			firstContact = time;
			contact = surface + height;
		}
	}
	return contact;
}

function forOverlappingTiles(x, y, halfWidth, height, visit) {
	const left = Math.max(0, Math.floor((x - halfWidth + 0.01) / TILE_SIZE));
	const right = Math.min(levelWidth - 1, Math.floor((x + halfWidth - 0.01) / TILE_SIZE));
	const top = Math.max(0, Math.floor((y - height + 0.01) / TILE_SIZE));
	const bottom = Math.min(levelHeight - 1, Math.floor((y - 0.01) / TILE_SIZE));
	for (let row = top; row <= bottom; row++) {
		for (let col = left; col <= right; col++) {
			const tile = thisLevel[row][col];
			if (tileOverlapsY(tile, row, y - height, y) && visit(tile, col, row)) return true;
		}
	}
	return false;
}

function solidTile(tile) {
	const props = blockProperties[tile];
	return props[0] && props[1] && props[2] && props[3];
}

function touchesWater(entity) {
	return forOverlappingTiles(entity.x, entity.y, entity.w, entity.h, tile => tile === 130);
}

function updateSplitStatuses() {
	for (let i = 0; i < charCount; i++) {
		const entity = char[i];
		if (entity.charState < 5 || entity.deathTimer < 30) continue;
		if (entity.poisonUntil && levelTimer >= entity.poisonUntil) {
			entity.poisonUntil = 0;
			if (entity.frozen) thawCharacter(i);
			startDeath(i);
			if (entity.deathTimer < 30) endDeath(i);
			continue;
		}
		if (entity.id === DAVID && entity.scareEndsAt && levelTimer >= entity.scareEndsAt) {
			entity.scareEndsAt = 0;
			entity.justChanged = 2;
		}
		const inHeat = (entity.frozen || entity.id === ROBOTY || isIceBug(entity)) && somewhereHeated(i);
		if (entity.frozen && inHeat) thawCharacter(i);
		if (isIceBug(entity)) {
			const inWater = touchesWater(entity);
			if (!inWater) entity.thawedFromIce = false;
			if (inWater && !inHeat && !entity.thawedFromIce && !entity.frozen) freezeCharacter(i);
		}
		if (entity.id === ROBOTY) {
			entity.ventTicks = inHeat && !entity.frozen ? entity.ventTicks + 1 : 0;
			if (entity.ventTicks >= ROBOTY_HEAT_TICKS) startDeath(i);
		}
	}
}

function enemyLandingHeight(enemy, x, fromY, toY) {
	let landing = Infinity;
	visitTileArea(x - enemy.w, fromY - .01, x + enemy.w, toY + .01, (row, col) => {
		const tile = thisLevel[row][col];
		if (!blockProperties[tile][1]) return;
		const surface = row * TILE_SIZE + (halfBlock(tile)?.offset ?? 0);
		if (surface >= fromY - .01 && surface <= toY) landing = Math.min(landing, surface);
	});
	return landing;
}

function enemyGroundScore(enemy, target, direction, jump) {
	let {x, y, vx, vy} = enemy;
	let grounded = enemy.onob && !jump;
	if (jump) vy = characterJumpVelocity(enemy);
	const gravity = Math.sign(enemy.weight2) * Math.sqrt(Math.abs(enemy.weight2));
	const acceleration = enemy.id === STAPY && jump ? power * UPDATE2_ENTITIES.get(STAPY).speed : characterMovePower(enemy);
	let best = Infinity;
	for (let step = 0; step < 45; step++) {
		const damping = grounded ? enemy.friction : 1 - (1 - enemy.friction) * .12;
		const throttle = direction * (target.x - x) > Math.abs(vx) * 2 ? direction : 0;
		vx = vx * damping + throttle * acceleration;
		const nextX = x + vx;
		if (entityFits(nextX, y, enemy.w, enemy.h, enemy)) x = nextX;
		else vx = 0;
		vy += gravity;
		if (enemy.id === FOLDY) vy = Math.min(vy, 2.2);
		const landing = vy >= 0 ? enemyLandingHeight(enemy, x, y, y + vy) : Infinity;
		grounded = landing !== Infinity;
		if (grounded) {
			y = landing;
			vy = 0;
		} else if (entityFits(x, y + vy, enemy.w, enemy.h, enemy)) y += vy;
		else vy = 0;
		if (y >= levelHeight * TILE_SIZE) break;
		const danger = forOverlappingTiles(x, y + 1, enemy.w, enemy.h + 1,
			tile => blockProperties[tile].slice(4, 8).some(Boolean));
		if (danger) break;
		const gapX = Math.max(0, Math.abs(x - target.x) - enemy.w - target.w + 1);
		const gapY = Math.abs(y - target.y);
		const score = gapX + gapY * 1.15 + step * .22 + (jump ? 5 : 0);
		if (grounded || (gapX < 1 && gapY < enemy.h / 2)) best = Math.min(best, score);
	}
	return best;
}

function enemyFlightStep(enemy, target, speed) {
	const dy = target.y - target.h / 2 - (enemy.y - enemy.h / 2);
	const dx = target.x - enemy.x;
	const cap = value => Math.max(-speed, Math.min(speed, value));
	const direct = [cap(dx), cap(dy)];
	const fits = (x, y) => {
		if (x < enemy.w || x > levelWidth * TILE_SIZE - enemy.w ||
			y < enemy.h || y > levelHeight * TILE_SIZE) return false;
		if (enemy.id === BLACK_HOLE) return !forOverlappingTiles(x, y, enemy.w, enemy.h, (tile, col, row) => blackHoleBlocked(tile, col, row, enemy));
		return entityFits(x, y, enemy.w, enemy.h, enemy);
	};
	const continuous = (x, y) => enemy.id !== BELL || !enemy.rope ||
		Boolean(bellRope(x, y - enemy.h, enemy.rope));
	if (fits(enemy.x + direct[0], enemy.y + direct[1]) &&
		continuous(enemy.x + direct[0], enemy.y + direct[1])) return direct;

	const start = {x: enemy.x, y: enemy.y, first: null, col: 0, row: 0};
	const pending = [start];
	const seen = new Set(['0,0']);
	let best = start;
	let bestDistance = Math.hypot(dx, dy);
	for (let i = 0; i < pending.length && i < 220; i++) {
		const node = pending[i];
		const distance = Math.hypot(enemy.x + dx - node.x, enemy.y + dy - node.y);
		if (distance < bestDistance) {
			best = node;
			bestDistance = distance;
		}
		if (distance < speed) break;
		for (const [stepX, stepY] of cardinal) {
			const col = node.col + stepX;
			const row = node.row + stepY;
			const key = col + ',' + row;
			const x = enemy.x + col * speed;
			const y = enemy.y + row * speed;
			if (seen.has(key) || !fits(x, y) || (!node.first && !continuous(x, y))) continue;
			seen.add(key);
			pending.push({x, y, col, row, first: node.first ?? [stepX * speed, stepY * speed]});
		}
	}
	return best.first ?? [0, 0];
}

function steerEnemy(enemy) {
	const index = char.indexOf(enemy);
	if (enemy.deathTimer < 30 || enemy.frozen || ifCarried(index) || levelTimer < enemy.stunnedUntil) return;
	let nearest;
	let distance = 14 * TILE_SIZE;
	for (const target of char) {
		if (target.charState !== 10 || target.deathTimer < 30) continue;
		const gap = Math.hypot(target.x - enemy.x, target.y - enemy.y);
		if (gap < distance) {
			nearest = target;
			distance = gap;
		}
	}
	if (!nearest) {
		if (movesFreely(enemy)) enemy.vx = enemy.vy = 0;
		enemy.stopMoving();
		return;
	}
	if (movesFreely(enemy)) {
		const speed = 4 * power * UPDATE2_ENTITIES.get(enemy.id).speed;
		[enemy.vx, enemy.vy] = enemyFlightStep(enemy, nearest, speed);
		return;
	}
	if (!isContestantId(enemy.id)) return;
	const dx = nearest.x - enemy.x;
	const direction = Math.abs(dx) > 1 ? Math.sign(dx) : 0;
	if (enemy.id === DORA && enemy.lavaSwimming) {
		enemy.vy = Math.sign(nearest.y - enemy.y) * 2.4;
	} else if (enemy.submerged === 3 && enemy.weight2 > 0 && nearest.y < enemy.y) {
		enemy.swimUp(.14 / enemy.weight2);
		enemy.onob = false;
		fallOff(index);
	} else if (enemy.onob && enemy.landTimer > 2 && levelTimer >= (enemy.enemyPlanAt ?? 0)) {
		enemy.enemyPlanAt = levelTimer + 8;
		let best = {direction: 0, jump: false, score: Math.abs(dx) + Math.abs(nearest.y - enemy.y) * 1.15};
		for (const step of new Set([direction, -direction, -1, 1, 0])) {
			for (const jump of [false, true]) {
				if (!jump && enemy.id === STAPY) continue;
				const score = enemyGroundScore(enemy, nearest, step, jump);
				if (score < best.score) best = {direction: step, jump, score};
			}
		}
		enemy.enemyDirection = best.direction;
		if (best.jump) {
			enemy.jump(characterJumpVelocity(enemy));
			enemy.onob = false;
			fallOff(index);
		}
	}
	let step = enemy.lavaSwimming || enemy.submerged === 3 ? direction : (enemy.enemyDirection ?? direction);
	if (!enemy.onob && step && step !== direction && Math.abs(dx) < enemy.w + nearest.w) step = direction;
	if (step) enemy.moveHorizontal(step * characterMovePower(enemy));
	else enemy.stopMoving();
}

function updateEnemyContacts() {
	for (const attacker of char) {
		const hostile = isEnemy(attacker);
		if ((!hostile && !(isBug(attacker) && attacker.charState === 10)) ||
			attacker.frozen || attacker.deathTimer < 30 || levelTimer < attacker.stunnedUntil) continue;
		for (let i = 0; i < charCount; i++) {
			const target = char[i];
			const opponent = attacker !== target && (attacker.zombie ? target.charState >= 9 : hostile ? target.charState === 10 : isEnemy(target));
			if (!opponent || target.deathTimer < 30 ||
				Math.abs(target.x - attacker.x) >= target.w + attacker.w ||
				target.y <= attacker.y - attacker.h || attacker.y <= target.y - target.h) continue;
			if (zombieContact(attacker, i)) continue;
			if (attacker.zombie) continue;
			if (isIceBug(attacker)) {
				if (!somewhereHeated(i)) freezeCharacter(i);
			} else if (attacker.id === BLACK_HOLE) {
				continue; // Attraction and contact are handled together for every Black Hole.
			} else if (!isBug(attacker)) {
				startDeath(i);
			} else if (!target.poisonUntil) target.poisonUntil = levelTimer + GAME_TICKS_PER_SECOND;
		}
	}
}

// Crawl cells are a quarter tile wide. Bugs can climb solid faces and step onto
// ledges at the top. Away from surfaces they fall under normal gravity.
const CRAWL_CELL = TILE_SIZE / 4;
const BUG_HALF_WIDTH = TILE_SIZE / 4;
const BUG_HEIGHT = TILE_SIZE / 4;

function crawlWallSide(x, y) {
	for (const side of [-1, 1]) {
		if (forOverlappingTiles(x + side * 0.05, y, BUG_HALF_WIDTH, BUG_HEIGHT, solidTile)) return side;
	}
	return 0;
}

function crawlStepOpen(x, y, nextX, nextY) {
	if (nextX - BUG_HALF_WIDTH < 0 || nextX + BUG_HALF_WIDTH > levelWidth * TILE_SIZE ||
		nextY < BUG_HEIGHT || nextY >= levelHeight * TILE_SIZE) return false;
	if (forOverlappingTiles(nextX, nextY, BUG_HALF_WIDTH, BUG_HEIGHT, solidTile)) return false;
	if (nextX !== x) {
		const edge = x < nextX ? BUG_HALF_WIDTH - 0.01 : -BUG_HALF_WIDTH + 0.01;
		const col = Math.floor((nextX + edge) / TILE_SIZE);
		if (col !== Math.floor((x + edge) / TILE_SIZE)) {
			for (let row = Math.floor((y - BUG_HEIGHT + 0.01) / TILE_SIZE); row <= Math.floor((y - 0.01) / TILE_SIZE); row++) {
				const tile = thisLevel[row]?.[col] ?? 0;
				if (tileOverlapsY(tile, row, nextY - BUG_HEIGHT, nextY) &&
					blockProperties[tile][nextX > x ? 2 : 3]) return false;
			}
		}
	}
	if (nextY > y && forOverlappingTiles(nextX, nextY, BUG_HALF_WIDTH, nextY - y,
		tile => blockProperties[tile][1])) return false;
	if (nextY < y && forOverlappingTiles(nextX, y - BUG_HEIGHT,
		BUG_HALF_WIDTH, y - nextY, tile => blockProperties[tile][0])) return false;
	return true;
}

function findCrawlStep(bug, target) {
	const startX = Math.round(bug.x / CRAWL_CELL) * CRAWL_CELL;
	const startY = Math.round(bug.y / CRAWL_CELL) * CRAWL_CELL;
	const start = {x: startX, y: startY, first: null};
	const pending = [start];
	const seen = new Set([startX + ',' + startY]);
	let best = start;
	let bestDistance = Infinity;

	for (let i = 0; i < pending.length; i++) {
		const node = pending[i];
		const {x, y} = node;
		const distance = Math.abs(x - target.x) + Math.abs(y - target.y);
		if (distance < bestDistance) {
			best = node;
			bestDistance = distance;
		}
		if (Math.abs(x - target.x) < target.w + BUG_HALF_WIDTH - CRAWL_CELL / 2 &&
			y > target.y - target.h + CRAWL_CELL / 2 && y - BUG_HEIGHT < target.y) return node.first;

		const supported = !crawlStepOpen(x, y, x, y + CRAWL_CELL);
		const edges = [];
		for (const direction of [-1, 1]) {
			const nextX = x + direction * CRAWL_CELL;
			const ontoLedge = !supported && !crawlStepOpen(nextX, y, nextX, y + CRAWL_CELL);
			edges.push({x: nextX, y: supported || ontoLedge ? y : y + CRAWL_CELL, ontoLedge});
		}
		if (!supported) edges.push({x, y: y + CRAWL_CELL});
		if (crawlWallSide(x, y)) edges.push({x, y: y - CRAWL_CELL});

		for (const edge of edges) {
			const {x: nextX, y: nextY} = edge;
			const key = nextX + ',' + nextY;
			if (seen.has(key) || !crawlStepOpen(x, y, nextX, nextY)) continue;
			seen.add(key);
			pending.push({x: nextX, y: nextY, first: node.first ?? edge});
		}
	}
	return best.first;
}

function enemySeesCharacter(enemy, target) {
	const centerY = enemy.y - enemy.h / 2;
	const dx = target.x - enemy.x;
	const dy = target.y - target.h / 2 - centerY;
	const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / CRAWL_CELL);
	for (let i = 1; i < steps; i++) {
		const col = Math.floor((enemy.x + dx * i / steps) / TILE_SIZE);
		const sampleY = centerY + dy * i / steps;
		const row = Math.floor(sampleY / TILE_SIZE);
		const tile = thisLevel[row]?.[col] ?? 0;
		if (solidTile(tile) && tileOverlapsY(tile, row, sampleY, sampleY)) return false;
	}
	return true;
}

function steerBug(bug) {
	bug.climbWallSide = 0;
	if (bug.frozen || bug.deathTimer < 30 || levelTimer < bug.stunnedUntil) {
		if (!ifCarried(char.indexOf(bug))) bug.vx = 0;
		return;
	}
	if (levelTimer >= bug.nextPlanAt || (bug.bugPlan &&
		Math.abs(bug.x - bug.bugPlan.x) < 0.01 && Math.abs(bug.y - bug.bugPlan.y) < 0.01)) {
		let nearest = Infinity;
		for (const target of char) {
			if (target.charState !== 10 || target.deathTimer < 30) continue;
			const distance = Math.hypot(bug.x - target.x, bug.y - target.y);
			if (distance < nearest && enemySeesCharacter(bug, target)) {
				bug.bugTarget = target;
				nearest = distance;
			}
		}
		if (bug.bugTarget?.charState !== 10 || bug.bugTarget.deathTimer < 30) bug.bugTarget = null;
		bug.bugPlan = bug.bugTarget ? findCrawlStep(bug, bug.bugTarget) : null;
		bug.nextPlanAt = levelTimer + 9;
	}
	// With Book's standard friction, the running speed is power * .8 / (1 - .8).
	const speed = power * 4 * 0.6;
	const dx = bug.bugPlan ? bug.bugPlan.x - bug.x : 0;
	bug.vx = Math.sign(dx) * Math.min(Math.abs(dx), speed);
	if (!bug.bugPlan) return;

	const dy = bug.bugPlan.y - bug.y;
	if (dy < -0.01 && Math.abs(dx) < 0.01) {
		bug.climbWallSide = crawlWallSide(bug.x, bug.y);
		if (bug.climbWallSide) {
			bug.onob = false;
			bug.vy = Math.max(dy, -speed);
		}
	} else if (bug.bugPlan.ontoLedge && Math.abs(dy) < 0.01) {
		bug.vy = 0;
	}
}

function steerPlayableBug(index) {
	const bug = char[index];
	const previousWall = bug.climbWallSide;
	bug.climbWallSide = 0;
	if (bug.charState !== 10 || bug.deathTimer < 30 || ifCarried(index)) return;
	const speed = power * 4 * 0.6;
	bug.vx = Math.max(-speed, Math.min(speed, bug.vx));
	if (index !== control || !_keysDown[38]) return;

	const side = crawlWallSide(bug.x, bug.y);
	if (side) {
		if (bug.standingOn >= 0) fallOff(index);
		const edge = Math.floor((bug.y - 0.01) / TILE_SIZE) * TILE_SIZE;
		bug.climbWallSide = side;
		bug.onob = false;
		bug.vx = 0;
		bug.vy = Math.max(-speed, edge - bug.y);
	} else if (previousWall && _keysDown[previousWall < 0 ? 37 : 39]) {
		// Step onto the ledge before gravity resumes.
		bug.vx = previousWall * speed;
		bug.vy = 0;
	}
}

function moveSpecialPlatformRiders() {
	for (const platform of char) {
		if (!isSpecialPlatform(platform) || !platform.stoodOnBy.length) continue;
		const dx = platform.x - platform.frameStartX;
		for (const index of [...platform.stoodOnBy]) {
			const rider = char[index];
			const y = platform.y - standingHeight(rider);
			const existingRider = rider.frameStartStandingOn === rider.standingOn;
			let x = rider.x + (existingRider ? dx : 0);
			if (isRobotyPlatform(platform)) {
				const side = Math.sign(rider.frameStartX - platform.frameStartX || x - platform.x || 1);
				const innerEdge = rider.platformHeight === ROBOTY_PLATFORM_HEIGHT ? ROBOTY_NECK_HALF_WIDTH :
					rider.platformHeight === ROBOTY_HEAD_TOP ? ROBOTY_ANTENNA_HALF_WIDTH : 0;
				if (existingRider && innerEdge && (x - platform.x) * side < innerEdge) {
					x = platform.x + side * innerEdge;
				}
				if (!robotySurfaceCovers(platform, rider, rider.platformHeight, Math.abs(x - platform.x))) {
					fallOff(index);
					continue;
				}
			}
			if (forOverlappingTiles(x, y, rider.w, rider.h, solidTile)) {
				fallOff(index);
				continue;
			} else rider.x = x;
			rider.y = y;
			rider.py = y;
			rider.px = rider.x;
			rider.vy = platform.vy;
			rider.onob = true;
		}
	}
}

async function loadCharacterReference(file) {
	const image = new Image();
	image.src = 'visuals/characters/' + file;
	await image.decode();
	return image;
}

async function makeBugSprite(id) {
	const ice = id >= FIRST_BUG + 2;
	const source = await loadCharacterReference(ice ? 'blue-bug.webp' : 'red-bug.webp');
	const sprite = document.createElement('canvas');
	sprite.width = 15 * scaleFactor;
	sprite.height = Math.round(7.5 * scaleFactor);
	const ctx = sprite.getContext('2d');
	ctx.drawImage(source, 0, 0, sprite.width, sprite.height);
	if (id === FIRST_BUG || id === LAST_BUG) {
		const pixels = ctx.getImageData(0, 0, sprite.width, sprite.height);
		for (let i = 0; i < pixels.data.length; i += 4) {
			const [red, green, blue] = pixels.data.subarray(i, i + 3);
			if (id === FIRST_BUG && red > 95 && red > Math.max(green, blue) * 1.35) {
				pixels.data[i] = red * 0.68;
				pixels.data[i + 1] = green + 25;
				pixels.data[i + 2] = red * 0.9;
			} else if (id === LAST_BUG && blue > red + 12) {
				const light = 165 + blue * 0.31;
				pixels.data[i] = light;
				pixels.data[i + 1] = light + 5;
				pixels.data[i + 2] = light + 12;
			}
		}
		ctx.putImageData(pixels, 0, 0);
	}
	return sprite;
}

let davidNormalReference;
let davidScareSprite;

function drawDavid(ctx, david) {
	if (Math.abs(david.vx) > 0.1) david.facingRight = david.vx > 0;
	const image = david.scareEndsAt ? davidScareSprite : davidNormalReference;
	ctx.save();
	// The artwork faces left before mirroring. Sparks are drawn separately.
	if (david.facingRight) ctx.scale(-1, 1);
	ctx.drawImage(image, -david.w, -david.h, david.w * 2, david.h);
	ctx.restore();
}

function poisonProgress(entity) {
	if (!entity.poisonUntil) return 0;
	const remaining = entity.poisonUntil - levelTimer;
	return Math.max(0, Math.min(1, (GAME_TICKS_PER_SECOND - remaining) / (GAME_TICKS_PER_SECOND - 1)));
}

function applyPoisonTint(context, entity) {
	const progress = poisonProgress(entity);
	if (!progress) return;
	const tint = 'grayscale(' + progress + ') sepia(' + progress + ') hue-rotate(' +
		(65 * progress) + 'deg) saturate(' + (1 + 4 * progress) + ')';
	context.filter = context.filter === 'none' ? tint : context.filter + ' ' + tint;
}

function drawSplitCharacterEffects(ctx, entity) {
	if (entity.poisonUntil) {
		const progress = poisonProgress(entity);
		const red = Math.round(167 - progress * 106);
		const green = Math.round(64 + progress * 151);
		const blue = Math.round(189 - progress * 118);
		ctx.fillStyle = 'rgb(' + red + ',' + green + ',' + blue + ')';
		ctx.beginPath();
		ctx.arc(entity.x, entity.y - entity.h - 6, 4, 0, Math.PI * 2);
		ctx.fill();
	}
	if (entity.id === DAVID && entity.scareEndsAt) {
		ctx.strokeStyle = '#ffde24';
		ctx.lineWidth = 2;
		for (const direction of [-1, 1]) {
			const x = entity.x + direction * (entity.w + levelTimer % 5);
			const y = entity.y - entity.h + 13;
			ctx.beginPath();
			ctx.moveTo(x + direction * 7, y - 8);
			ctx.lineTo(x - direction * 2, y);
			ctx.lineTo(x + direction * 5, y + 2);
			ctx.lineTo(x, y + 10);
			ctx.stroke();
		}
	}
}

function resolveFrozenSides(index) {
	const rider = char[index];
	for (let i = 0; i < charCount; i++) {
		const block = char[i];
		if (i === index || !block.frozen || ifCarried(i) || rider.standingOn === i) continue;
		if (rider.y <= block.y - block.h || rider.y - rider.h >= block.y ||
			Math.abs(rider.x - block.x) >= rider.w + block.w) continue;

		const extent = rider.w + block.w;
		if (rider.px <= block.x - extent || rider.px >= block.x + extent) {
			rider.x = block.x + Math.sign(rider.px - block.x) * extent;
			rider.vx = 0;
		} else if (rider.py - rider.h >= block.y && rider.vy < 0) {
			rider.y = block.y + rider.h;
			rider.vy = 0;
		}
	}
}

async function openMechanicsTestLevel() {
	try {
		const response = await fetch('data/mechanics-test.txt?v=2');
		if (!response.ok) throw new Error('Test level download failed');
		const level = await response.text();
		if (menuScreen !== 0) return;
		menuLevelCreator();
		readLevelString(level);
		testLevelCreator();
	} catch (error) {
		console.error(error);
		window.alert('The mechanics test level could not load.');
	}
}

function getPackArrival() {
	const arrival = (playMode === 0 ? packArrivals : replayArrivals)[currentLevel];
	if (arrival) return arrival;
	// Older saves can still use the route to select the first controlled character.
	const path = playMode === 0 ? activeSplitPath : replaySplitPath;
	return path?.start === currentLevel ? {entrant: path.character} : null;
}

function getPackCast(spawns, arrival) {
	const cast = [];
	for (const spawn of spawns) {
		const [, x, , y, , state] = spawn;
		if (playingLevelpack && (x < 0 || y < 0)) continue;
		cast.push({spawn, state});
	}
	if (!arrival) return cast;
	for (const entrant of arrival.entrants ?? [arrival.entrant]) {
		if (entrant === undefined) continue;
		const placed = cast.find(({spawn}) => spawn[0] === entrant);
		if (placed) {
			if (placed.state === 9) placed.state = 10;
			continue;
		}
		if (arrival.anchor === undefined && !arrival.entrants) continue;
		const anchor = cast.find(({state}) => state === 10)?.spawn ??
			cast.find(({spawn}) => spawn[0] === arrival.anchor)?.spawn;
		const position = anchor?.slice(1, 5) ?? arrival.position;
		if (position) cast.push({spawn: [entrant, ...position, 10], state: 10});
	}
	return cast;
}

function packSacrifices() {
	const quota = playingLevelpack && playMode < 2 ? Math.max(0, mdao[currentLevel] - (mdao[currentLevel - 1] ?? 0)) : 0;
	return quota ? char.filter(entity => canRecoverCharacter(entity) && entity.pcharState >= 9)
		.slice(0, quota).map(entity => entity.id) : [];
}

function normalGateReady() {
	if (!charsAtEnd) return false;
	const livingAtGate = char.filter(entity => entity.atEnd && entity.charState === 10 && entity.deathTimer >= 30).length;
	return livingAtGate > 0 && livingAtGate >= charCount2 - packSacrifices().length;
}

function recordPackArrival(destination, split) {
	const arrivals = playMode === 0 ? packArrivals : replayArrivals;
	if (split) {
		arrivals[destination] = {entrant: split.character};
		return;
	}
	const path = playMode === 0 ? activeSplitPath : replaySplitPath;
	if (packPathMembership[destination]?.length || (isOnSharedPath(destination, path) && destination === path.reunion)) {
		const entering = char.filter(entity => entity.atEnd && entity.charState === 10 && entity.deathTimer >= 30);
		const lead = entering.includes(char[control]) ? char[control] : entering[0];
		if (lead) {
			const x = Math.min(Math.max(lead.x / TILE_SIZE, 1), levels[destination][0].length - 1);
			const y = Math.min(Math.max(lead.y / TILE_SIZE, 1), levels[destination].length - 1);
			const point = [x, y].flatMap(value => [Math.floor(value), Math.floor(value % 1 * 100)]);
			arrivals[destination] = {entrant: lead.id, entrants: [...new Set(entering.map(entity => entity.id))],
				position: point};
		}
		return;
	}

	const [anchor] = packSacrifices();
	if (anchor !== undefined) {
		// Keep the survivor's spawn fallback without importing any prior deaths.
		const entrant = char[control]?.atEnd ? char[control] : char.find(entity => entity.atEnd);
		const spawn = startLocations[currentLevel].find(([id, , , , , state]) => id === entrant.id && state >= 9);
		const position = spawn?.slice(1, 5) ?? getPackArrival()?.position;
		arrivals[destination] = {entrant: entrant.id, anchor, position};
	} else {
		delete arrivals[destination];
	}
}
