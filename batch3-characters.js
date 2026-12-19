const ROCKY = 26;
const LIY = 27;
const TREE = 28;
const LEAFY = 29;
const BARF_BAG = 30;
const NEEDLE = 31;
const GOLF_BALL = 32;
const FANNY = 33;
const LOSER = 34;
const SNOWBALL = 59;
const EIGHT_BALL = 60;
const TENNIS_BALL = 61;
const MARKER = 62;
const MARKER_CAP = 63;

const batch3Specs = [
	[ROCKY, 'Rocky', 1.5, 2, .85, 2.5, .56, false],
	[LIY, 'Liy', null, null, 1, undefined, null, true],
	[TREE, 'Tree', 3, 2, .90, 2, .64, true],
	[LEAFY, 'Leafy', 2.5, 2, 1.2, 3.5, .14, true],
	[BARF_BAG, 'Barf Bag', 2.5, 2, 1, 3, .32, true],
	[NEEDLE, 'Needle', 3, .5, 1.6, 3.5, .23, true],
	[GOLF_BALL, 'Golf Ball', 2, 2, .95, 3, .46, false],
	[FANNY, 'Fanny', 3, 2, .90, 2.5, .39, false],
	[LOSER, 'Loser', 2, 2, 1.1, 3.5, .36, true],
	[SNOWBALL, 'Snowball', 3, 3, 1.3, 3, .90, true],
	[EIGHT_BALL, '8-Ball', 2.5, 2.5, .75, 2, 1.05, false],
	[TENNIS_BALL, 'Tennis Ball', 2.5, 2.5, .95, 3.5, .22, false],
	[MARKER, 'Marker', 3, .9, 1, 3, .27, false],
];
for (const [id, name, height, width, speed, jump, weight, arms] of batch3Specs) {
	UPDATE2_ENTITIES.set(id, {name, height, width, speed, jump, weight, arms, assetFolder: 'batch3'});
}
UPDATE2_ENTITIES.set(MARKER_CAP, {name: 'Marker Cap', height: 1, width: .9, weight: .14,
	arms: false, object: true, assetFolder: 'batch3'});

const batch3Rigs = new Map([
	[ROCKY, {legs: [[.28,.87],[.69,.87]], eyes:[.49,.58], mouth:[.49,.76]}],
	[LIY, {arms:[[.10,.60],[.88,.60]], legs:[[.28,.92],[.68,.92]], eyes:[.49,.60], mouth:[.49,.73]}],
	[TREE, {arms:[[.39,.76],[.65,.76]], legs:[[.43,.95],[.60,.95]], eyes:[.55,.61], mouth:[.55,.73]}],
	[LEAFY, {arms:[[.20,.55],[.74,.55]], legs:[[.30,.85],[.65,.85]], eyes:[.43,.58], mouth:[.43,.71]}],
	[BARF_BAG, {arms:[[.18,.56],[.82,.56]], legs:[[.26,.91],[.74,.91]], eyes:[.50,.51], mouth:[.50,.66]}],
	[NEEDLE, {arms:[[.18,.60],[.81,.60]], legs:[[.29,.89],[.70,.89]], eyes:[.49,.62], mouth:[.49,.72]}],
	[GOLF_BALL, {legs:[[.27,.88],[.73,.88]], eyes:[.49,.42], mouth:[.49,.57]}],
	[FANNY, {legs:[[.38,.91],[.65,.91]], eyes:[.45,.40], mouth:[.45,.56]}],
	[LOSER, {arms:[[.13,.53],[.87,.53]], legs:[[.37,.88],[.63,.88]], eyes:[.49,.46], mouth:[.49,.59]}],
	[SNOWBALL, {arms:[[.12,.57],[.86,.57]], legs:[[.28,.88],[.71,.88]], eyes:[.49,.44], mouth:[.49,.58]}],
	[EIGHT_BALL, {rolling:true, eyes:[.50,.60], mouth:[.50,.73], ink:'#fff'}],
	[TENNIS_BALL, {legs:[[.27,.87],[.73,.87]], eyes:[.49,.44], mouth:[.49,.59]}],
	[MARKER, {legs:[[.27,.95],[.73,.95]], eyes:[.48,.69], mouth:[.48,.78]}],
]);
const uncappedMarkerRig = {...batch3Rigs.get(MARKER), eyes:[.48,.38], mouth:[.48,.55]};
let uncappedMarkerSprite;

function isContestantId(id) {
	return id < 35 || batch3Rigs.has(id);
}

function canOperateHPRC(entity) {
	return entity.hasArms || entity.id === GOLF_BALL || entity.id === TENNIS_BALL;
}

function isWaterBarfBag(entity) {
	return entity.id === BARF_BAG && entity.submerged > 0 && !entity.zombie;
}

function heatResistanceTicks(entity) {
	if (entity.id === NEEDLE) return 8 * GAME_TICKS_PER_SECOND;
	if (entity.id === SNOWBALL) return 2 * GAME_TICKS_PER_SECOND;
	return 0;
}

function facingDirection(entity) {
	return entity.dire <= 2 ? -1 : 1;
}

function livingContestant(entity) {
	return isContestantId(entity.id) && entity.charState >= 7 && entity.deathTimer >= 30;
}

function batch3Targets(source, range) {
	const direction = facingDirection(source);
	return char.filter(target => target !== source && target.charState >= 5 && target.deathTimer >= 30 &&
		!target.frozen && !ifCarried(char.indexOf(target)) &&
		(target.x - source.x) * direction >= -target.w &&
		Math.abs(target.x - source.x) <= range + target.w &&
		Math.abs(target.y - target.h / 2 - (source.y - source.h / 2)) <= (source.h + target.h) / 2 &&
		enemySeesCharacter(source, target));
}

function activateRocky(index) {
	const rocky = char[index];
	const direction = facingDirection(rocky);
	const acid = rocky.acidCharges > 0;
	if (!acid) {
		const meal = batch3Targets(rocky, TILE_SIZE).filter(target =>
			livingContestant(target) && !isBug(target)).sort((a, b) => Math.abs(a.x - rocky.x) - Math.abs(b.x - rocky.x))[0];
		if (meal) {
			const mealIndex = char.indexOf(meal);
			startDeath(mealIndex);
			if (meal.deathTimer < 30) rocky.acidCharges = (rocky.acidCharges ?? 0) + 1;
			return true;
		}
	}
	const height = rocky.y - rocky.h * .35;
	const row = Math.floor(height / TILE_SIZE);
	let end = rocky.x + direction * TILE_SIZE * (acid ? 3 : 1);
	if (acid) {
		rocky.acidCharges--;
		let changed = false;
		for (let x = rocky.x + direction * rocky.w; Math.abs(x - rocky.x) <= TILE_SIZE * 3; x += direction * 3) {
			const col = Math.floor(x / TILE_SIZE);
			const tile = thisLevel[row]?.[col];
			if (tile === BREAKABLE_GROUND || tile === BATCH3_CRUMBLING || tile === BATCH3_GLASS) {
				thisLevel[row][col] = 0;
				changed = true;
				end = x;
				break;
			}
			if (tile === undefined || solidTile(tile)) {
				end = x;
				break;
			}
		}
		for (const target of batch3Targets(rocky, Math.abs(end - rocky.x))) {
			if (isEnemy(target)) startDeath(char.indexOf(target));
		}
		if (changed) rebuildTerrainDrawing();
	}
	rocky.vomit = {acid, y:height, end, until:levelTimer + 14};
	return true;
}

function uncapMarker(index) {
	const marker = char[index];
	if (marker.capRemoved) return false;
	const [w,h,weight,h2,friction,,heat,,arms] = charD[MARKER_CAP];
	const y = marker.y - 2 * TILE_SIZE;
	const cap = new Character(MARKER_CAP,marker.x,y,marker.x,y,6,w,h,weight,weight,h2,friction,heat,arms,0);
	appendRuntimeEntity(cap);
	marker.capRemoved = true;
	marker.h = 2 * TILE_SIZE;
	marker.h2 = Math.min(marker.h2, marker.h);
	marker.justChanged = 2;
	return true;
}

function activateBatch3Ability(index) {
	const entity = char[index];
	if (!entity || entity.charState !== 10 || entity.deathTimer < 30 || entity.frozen || ifCarried(index)) return false;
	switch (entity.id) {
		case ROCKY: return activateRocky(index);
		case NEEDLE:
			entity.slapUntil = levelTimer + 12;
			for (const target of batch3Targets(entity, TILE_SIZE * 1.5)) {
				fallOff(char.indexOf(target));
				target.vx = facingDirection(entity) * 8;
				target.vy = -3;
				target.onob = false;
			}
			return true;
		case FANNY:
			entity.windOn = !entity.windOn;
			return true;
		case MARKER: return uncapMarker(index);
		default: return false;
	}
}

function infectContestant(index) {
	const entity = char[index];
	if (entity.zombie) return;
	if (entity.carry) putDown(index);
	if (ifCarried(index)) putDown(entity.carriedBy);
	if (entity.charState >= 9) {
		removeFromGate(entity);
		charCount2--;
	}
	entity.zombie = true;
	entity.charState = ENEMY_STATE;
	entity.nextPlanAt = entity.enemyPlanAt = levelTimer;
	if (index === control) changeControl();
}

function updateBatch3Characters() {
	for (const entity of char) entity.windSpeed = 0;
	for (const [index, entity] of char.entries()) {
		if (entity.deathTimer < 30 || entity.frozen || entity.charState < 5) continue;
		if (entity.id === BARF_BAG && entity.charState >= 7 && inLiquid(entity, BATCH3_CONTAMINATED_LAVA))
			infectContestant(index);
		const resistance = heatResistanceTicks(entity);
		if (resistance) {
			const inLava = inLiquid(entity, 103) || inLiquid(entity, BATCH3_CONTAMINATED_LAVA);
			entity.heatExposure = inLava || somewhereHeated(index) || entity.heated > 0
				? (entity.heatExposure ?? 0) + 1 : 0;
			if (entity.heatExposure >= resistance) startDeath(index);
		}
		if (entity.id !== FANNY || !entity.windOn) continue;
		const direction = facingDirection(entity);
		for (const target of batch3Targets(entity, 4 * TILE_SIZE)) {
			const bookWeight = charD[1][2];
			const multiplier = target.weight2 < bookWeight ? 2 : target.weight2 === bookWeight ? 1.5 : 1;
			const speed = 2.48 * multiplier;
			target.windSpeed += speed * direction;
		}
	}
}

function applyBatch3Wind(entity) {
	const wind = entity.windSpeed;
	if (wind) entity.vx = Math.sign(wind) * Math.max(Math.abs(wind), entity.vx * Math.sign(wind));
}

function zombieContact(attacker, index) {
	const target = char[index];
	if (!attacker.zombie || !livingContestant(target) || target.zombie || target.id === BLACK_HOLE) return false;
	infectContestant(index);
	return true;
}

function drawBatch3Effect(context, entity) {
	if (entity.vomit?.until > levelTimer) {
		const {acid,y,end} = entity.vomit;
		context.fillStyle = acid ? '#8ecb32' : '#bca245';
		for (let i = 1; i <= 4; i++) {
			context.beginPath();
			context.arc(inter(entity.x, end, i / 4), y + (i % 2) * 4, 3 - i * .35, 0, Math.PI * 2);
			context.fill();
		}
	}
	if (entity.id !== FANNY || !entity.windOn) return;
	const direction = facingDirection(entity);
	context.strokeStyle = '#c2dce2';
	context.lineWidth = 1.4;
	for (let line = 0; line < 3; line++) {
		const distance = 15 + (levelTimer * 3 + line * 29) % 93;
		const y = entity.y - entity.h * (.44 + line * .14);
		context.beginPath();
		context.moveTo(entity.x + distance * direction, y);
		context.lineTo(entity.x + (distance + 12) * direction, y - 2);
		context.stroke();
	}
}

function ignoreBatch3Hazard(entity, tile) {
	if (tile === BATCH3_CONTAMINATED_LAVA && (entity.id === BARF_BAG || entity.zombie)) return true;
	return isLava(tile) && heatResistanceTicks(entity) > 0 && (entity.heatExposure ?? 0) < heatResistanceTicks(entity);
}
