// These timers count gameplay ticks, so pausing never consumes an ability or status timer.
const GAME_TICKS_PER_SECOND = 60;
const TILE_SIZE = 30;
const DAVID = 10;
const FIRST_BUG = 11;
const LAST_BUG = 14;
const ROBOTY_PLATFORM_HEIGHT = 75;
const ROBOTY_NECK_HALF_WIDTH = 15;
const ROBOTY_HEAT_TICKS = 8 * GAME_TICKS_PER_SECOND;
const BUG_COLORS = ['#8b3fc5', '#d63c48', '#329be7', '#e8efff'];

function isBug(entity) {
	return entity.id >= FIRST_BUG && entity.id <= LAST_BUG;
}

function isIceBug(entity) {
	return isBug(entity) && entity.id >= FIRST_BUG + 2;
}

function isSpecialPlatform(entity) {
	return entity.frozen || (entity.id === ROBOTY && entity.charState >= 7 && entity.deathTimer >= 30);
}

function platformHeightFor(platform, rider) {
	if (platform.id === ROBOTY && !platform.frozen &&
		Math.abs(rider.x - platform.x) >= ROBOTY_NECK_HALF_WIDTH) return ROBOTY_PLATFORM_HEIGHT;
	return platform.h;
}

function standingHeight(rider) {
	const platform = char[rider.standingOn];
	return isSpecialPlatform(platform) ? (rider.platformHeight ?? platform.h) : platform.h;
}

function characterMovePower(entity) {
	if (entity.id === ROBOTY) return power * 0.35;
	if (entity.id === DAVID) return power * 1.1;
	return power;
}

function characterJumpVelocity(entity) {
	if (entity.id !== ROBOTY) return -jumpPower;
	// The engine applies gravity before moving on each tick. Solve for a 3 px apex.
	const height = TILE_SIZE * 0.1;
	const gravity = Math.sqrt(entity.weight2);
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
	return entity.charState === 1 && entity.pcharState >= 7 && !entity.poisonedDeath && !entity.poisonUntil && !isBug(entity);
}

function playDavidVoice() {
	const voice = new Audio('data/david-distorted.mp3');
	voice.volume = 0.6;
	void voice.play().catch(() => {});
}

function activateJumpscare(index) {
	const david = char[index];
	if (!david || david.id !== DAVID || david.charState !== 10 || david.deathTimer < 30 ||
		levelTimer < david.scareReadyAt) return false;
	david.scareReadyAt = levelTimer + 5 * GAME_TICKS_PER_SECOND;
	david.scareEndsAt = levelTimer + 30;
	david.w = 18.75;
	david.h = 82.5;
	david.justChanged = 2;
	for (const enemy of char) {
		if (!isBug(enemy) || enemy.charState === 1 || enemy.deathTimer < 30) continue;
		if (Math.hypot(enemy.x - david.x, enemy.y - david.y) <= 3 * TILE_SIZE) {
			enemy.stunnedUntil = levelTimer + 2 * GAME_TICKS_PER_SECOND;
			enemy.vx = 0;
			enemy.bugPlan = null;
			enemy.nextPlanAt = enemy.stunnedUntil;
		}
	}
	playDavidVoice();
	return true;
}

function forOverlappingTiles(x, y, halfWidth, height, visit) {
	const left = Math.max(0, Math.floor((x - halfWidth + 0.01) / TILE_SIZE));
	const right = Math.min(levelWidth - 1, Math.floor((x + halfWidth - 0.01) / TILE_SIZE));
	const top = Math.max(0, Math.floor((y - height + 0.01) / TILE_SIZE));
	const bottom = Math.min(levelHeight - 1, Math.floor((y - 0.01) / TILE_SIZE));
	for (let row = top; row <= bottom; row++) {
		for (let col = left; col <= right; col++) {
			if (visit(thisLevel[row][col])) return true;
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
			entity.poisonedDeath = true;
			if (entity.frozen) thawCharacter(i);
			startDeath(i);
			if (entity.deathTimer < 30) endDeath(i);
			continue;
		}
		if (entity.id === DAVID && entity.scareEndsAt && levelTimer >= entity.scareEndsAt) {
			entity.scareEndsAt = 0;
			entity.w = 15;
			entity.h = 75;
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

function updateBugContacts() {
	for (const bug of char) {
		if (!isBug(bug) || bug.frozen || bug.charState < 7 || bug.deathTimer < 30 || levelTimer < bug.stunnedUntil) continue;
		for (let i = 0; i < charCount; i++) {
			const target = char[i];
			if (target.charState !== 10 || isBug(target) || target.deathTimer < 30 ||
				Math.abs(target.x - bug.x) >= target.w + bug.w ||
				target.y <= bug.y - bug.h || bug.y <= target.y - target.h) continue;
			if (isIceBug(bug)) {
				if (!somewhereHeated(i)) freezeCharacter(i);
			} else if (!target.poisonUntil) target.poisonUntil = levelTimer + GAME_TICKS_PER_SECOND;
		}
	}
}

// Crawl cells are a quarter tile wide. Grounded edges lead sideways; airborne
// edges lead down or diagonally down. Hazards are deliberately left in the graph.
const CRAWL_CELL = TILE_SIZE / 4;
const BUG_HALF_WIDTH = TILE_SIZE / 4;
const BUG_HEIGHT = TILE_SIZE / 4;

function crawlStepOpen(x, y, nextX, nextY) {
	if (nextX - BUG_HALF_WIDTH < 0 || nextX + BUG_HALF_WIDTH > levelWidth * TILE_SIZE ||
		nextY < BUG_HEIGHT || nextY >= levelHeight * TILE_SIZE) return false;
	if (forOverlappingTiles(nextX, nextY, BUG_HALF_WIDTH, BUG_HEIGHT, solidTile)) return false;
	if (nextX !== x) {
		const edge = x < nextX ? BUG_HALF_WIDTH - 0.01 : -BUG_HALF_WIDTH + 0.01;
		const col = Math.floor((nextX + edge) / TILE_SIZE);
		if (col !== Math.floor((x + edge) / TILE_SIZE)) {
			for (let row = Math.floor((y - BUG_HEIGHT + 0.01) / TILE_SIZE); row <= Math.floor((y - 0.01) / TILE_SIZE); row++) {
				if (blockProperties[thisLevel[row]?.[col] ?? 0][nextX > x ? 2 : 3]) return false;
			}
		}
	}
	if (nextY > y && forOverlappingTiles(nextX, nextY, BUG_HALF_WIDTH, nextY - y,
		tile => blockProperties[tile][1])) return false;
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
		const nextY = supported ? y : y + CRAWL_CELL;
		for (const direction of supported ? [-1, 1] : [0, -1, 1]) {
			const nextX = x + direction * CRAWL_CELL;
			const key = nextX + ',' + nextY;
			if (seen.has(key) || !crawlStepOpen(x, y, nextX, nextY)) continue;
			seen.add(key);
			pending.push({x: nextX, y: nextY, first: node.first ?? {x: nextX, y: nextY}});
		}
	}
	return best.first;
}

function bugSeesCharacter(bug, target) {
	const dx = target.x - bug.x;
	const dy = target.y - target.h / 2 - bug.y + BUG_HEIGHT / 2;
	const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / CRAWL_CELL);
	for (let i = 1; i < steps; i++) {
		const col = Math.floor((bug.x + dx * i / steps) / TILE_SIZE);
		const row = Math.floor((bug.y - BUG_HEIGHT / 2 + dy * i / steps) / TILE_SIZE);
		if (solidTile(thisLevel[row]?.[col] ?? 0)) return false;
	}
	return true;
}

function steerBug(bug) {
	if (bug.frozen || bug.deathTimer < 30 || levelTimer < bug.stunnedUntil) {
		if (!ifCarried(char.indexOf(bug))) bug.vx = 0;
		return;
	}
	if (levelTimer >= bug.nextPlanAt || (bug.bugPlan && Math.abs(bug.x - bug.bugPlan.x) < 1)) {
		let nearest = Infinity;
		for (const target of char) {
			if (target.charState !== 10 || isBug(target) || target.deathTimer < 30) continue;
			const distance = Math.hypot(bug.x - target.x, bug.y - target.y);
			if (distance < nearest && bugSeesCharacter(bug, target)) {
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
}

function moveSpecialPlatformRiders() {
	for (const platform of char) {
		if (!isSpecialPlatform(platform) || !platform.stoodOnBy.length) continue;
		const dx = platform.x - platform.frameStartX;
		for (const index of [...platform.stoodOnBy]) {
			const rider = char[index];
			const y = platform.y - standingHeight(rider);
			const x = rider.x + dx;
			const hitNeck = platform.id === ROBOTY && !platform.frozen &&
				rider.platformHeight === ROBOTY_PLATFORM_HEIGHT && Math.abs(x - platform.x) < ROBOTY_NECK_HALF_WIDTH;
			if (hitNeck) rider.x = platform.x + Math.sign(rider.x - platform.frameStartX) * ROBOTY_NECK_HALF_WIDTH;
			else if (forOverlappingTiles(x, y, rider.w, rider.h, solidTile)) {
				fallOff(index);
				continue;
			} else rider.x = x;
			rider.y = y;
			rider.py = y;
			rider.vy = platform.vy;
			rider.onob = true;
		}
	}
}

function makeBugSprite(id) {
	const sprite = document.createElement('canvas');
	sprite.width = 15 * scaleFactor;
	sprite.height = 7.5 * scaleFactor;
	const ctx = sprite.getContext('2d');
	ctx.scale(scaleFactor, scaleFactor);
	ctx.strokeStyle = '#211829';
	ctx.lineWidth = 0.8;
	for (const x of [4, 7, 10]) {
		ctx.beginPath();
		ctx.moveTo(x, 4);
		ctx.lineTo(x - 1, 7);
		ctx.stroke();
	}
	ctx.fillStyle = BUG_COLORS[id - FIRST_BUG];
	ctx.beginPath();
	ctx.ellipse(6.4, 3.6, 5.4, 2.8, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.stroke();
	ctx.beginPath();
	ctx.ellipse(11.8, 4.3, 2.5, 2, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.stroke();
	ctx.fillStyle = '#18151e';
	ctx.fillRect(12.6, 3.7, 0.9, 0.9);
	return sprite;
}

let davidScareSprite;

function drawSplitCharacterEffects(ctx, entity) {
	if (entity.frozen) {
		ctx.fillStyle = '#88dbff77';
		ctx.strokeStyle = '#c8f4ff';
		ctx.lineWidth = 1.5;
		ctx.fillRect(entity.x - entity.w, entity.y - entity.h, entity.w * 2, entity.h);
		ctx.strokeRect(entity.x - entity.w, entity.y - entity.h, entity.w * 2, entity.h);
	}
	if (entity.poisonUntil) {
		ctx.fillStyle = '#a740bd';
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
		const response = await fetch('data/mechanics-test.txt?v=1');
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
