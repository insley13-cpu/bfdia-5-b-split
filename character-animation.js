// Coordinates are fractions of the unmirrored body image, measured from its
// top-left corner. A missing part is absent. Artwork stays at its native aspect ratio.
const characterRigs = new Map([
	...batch3Rigs,
	[BOTTLE, {
		arms: [[.15, .61], [.85, .61]], legs: [[.30, .91], [.70, .91]],
		eyes: [.54, .51], mouth: [.54, .66], limbSize: .82,
	}],
	[BOMBY, {
		arms: [[.14, .61], [.72, .65]], legs: [[.27, .89], [.56, .91]],
		eyes: [.41, .55], mouth: [.41, .72], ink: '#fff',
	}],
	[18, { // Grassy
		arms: [[.15, .76], [.85, .76]], legs: [[.31, .92], [.69, .92]],
		eyes: [.52, .72], mouth: [.52, .84],
	}],
	[BELL, {eyes: [.52, .56], mouth: [.52, .72], hanging: true}],
	[20, { // Coiny
		arms: [[.08, .57], [.88, .57]], legs: [[.28, .90], [.66, .90]],
		eyes: [.49, .44], mouth: [.49, .59],
	}],
	[21, { // Pin
		arms: [[.29, .65], [.71, .65]], legs: [[.28, .94], [.72, .94]],
		eyes: [.50, .59], mouth: [.50, .72], limbSize: .67,
	}],
	[BLACK_HOLE, {hovering: true}],
	[TEARDROP, {
		arms: [[.16, .73], [.86, .73]], legs: [[.31, .91], [.70, .91]],
		eyes: [.53, .67], mouth: [.53, .79],
	}],
	[STAPY, {
		arms: [[.08, .49], [.92, .52]], eyes: [.43, .32], mouth: [.43, .45],
		nativeFacing: -1, hopping: true,
	}],
	[FOLDY, {
		legs: [[.29, .91], [.71, .91]], eyes: [.52, .59], mouth: [.52, .77],
	}],
]);

// A short-lived visual cue for the actual throw action. Kept outside the
// character's simulation and save state.
const characterThrowPoses = new WeakMap();

function recordCharacterThrow(entity, tick) {
	if (characterRigs.get(entity.id)?.arms) characterThrowPoses.set(entity, tick);
}

function characterPose(entity, rig, tick, active, carried) {
	if (!active) return 'still';
	const release = tick - (characterThrowPoses.get(entity) ?? -Infinity);
	if (carried) return 'carried';
	if (entity.carry) return 'carry';
	if (release >= 0 && release < 12) return 'throw';
	if (entity.ropeClimb) return 'climb';
	if (rig.hanging || rig.hovering) return 'float';
	if (entity.submerged > 0 || entity.lavaSwimming) return 'swim';
	if (!entity.onob && Math.abs(entity.vy) > .2) return entity.vy < 0 ? 'jump' : 'fall';
	const speed = Math.abs(entity.vx);
	return speed > 3 ? 'run' : speed > .22 ? 'walk' : 'idle';
}

function drawCharacterLeg(context, hip, side, pose, stride, length, inkWidth) {
	let footX = hip[0] + side * length * .08;
	let footY = -inkWidth / 2;
	if (pose === 'walk' || pose === 'run' || pose === 'carry') {
		footX += stride * side * length;
		footY -= Math.max(0, stride * side) * length * .58;
	} else if (pose === 'swim' || pose === 'climb') {
		footX -= length * (.48 + stride * side * .35);
		footY -= length * (.32 + stride * side * .26);
	} else if (pose === 'jump' || pose === 'carried') {
		footX += side * length * .24;
		footY -= length * (side === 1 ? .55 : .30);
	} else if (pose === 'fall') {
		footX += side * length * .55;
		footY -= length * .12;
	}
	context.beginPath();
	context.moveTo(...hip);
	context.quadraticCurveTo(hip[0] + (footX - hip[0]) * .5, footY - length * .22, footX, footY);
	context.stroke();
	context.beginPath();
	context.ellipse(footX + length * .13, footY, Math.max(inkWidth * .70, length * .18), inkWidth * .58, 0, 0, Math.PI * 2);
	context.fill();
}

function drawCharacterArm(context, shoulder, side, pose, stride, length, grip) {
	let dx = side * length * .65 - stride * side * length * .70;
	let dy = length * .72;
	if (pose === 'swim' || pose === 'climb') {
		dx = side * length * .38 + stride * side * length * .85;
		dy = -length * (.28 + stride * side * .67);
	} else if (pose === 'jump' || pose === 'fall' || pose === 'carried') {
		dx = side * length * .95;
		dy = (pose === 'fall' ? -.60 : .24) * length;
	} else if (pose === 'throw' || pose === 'slap') {
		dx = length * (side === 1 ? 1.32 : .85) * stride;
		dy = -length * (.36 + stride * .48);
	}
	const [x, y] = grip ?? [shoulder[0] + dx, shoulder[1] + dy];
	context.beginPath();
	context.moveTo(...shoulder);
	context.quadraticCurveTo(shoulder[0] + (x - shoulder[0]) * .38, y + length * .18, x, y);
	context.stroke();
	context.beginPath();
	context.arc(x, y, context.lineWidth * .76, 0, Math.PI * 2);
	context.fill();
}

function drawCharacterEyes(context, position, size, blink, gaze) {
	for (const side of [-1, 1]) {
		context.beginPath();
		context.ellipse(position[0] + size * (side * .29 + gaze), position[1],
			size * .088, size * (blink ? .032 : .168), 0, 0, Math.PI * 2);
		context.fill();
	}
}

function drawCharacterMouth(context, position, size, expression) {
	const [x, y] = position;
	context.beginPath();
	if (expression === 'open') {
		context.ellipse(x, y, size * .20, size * .14, 0, 0, Math.PI * 2);
		context.fill();
		return;
	}
	context.lineWidth = size * .075;
	context.moveTo(x - size * .22, y);
	context.quadraticCurveTo(x, y + (expression === 'worried' ? -.14 : .21) * size, x + size * .22, y);
	context.stroke();
}

function drawModularCharacter(context, entity, image, tick, active, speaking, carried) {
	const rig = entity.id === MARKER && entity.capRemoved ? uncappedMarkerRig : characterRigs.get(entity.id) ?? {};
	let pose = characterPose(entity, rig, tick, active, carried);
	if (active && entity.slapUntil > tick) pose = 'slap';
	const inputFacing = entity.dire > 0 && entity.dire <= 2 ? -1 : 1;
	const facing = active && !carried && !entity.carry && pose !== 'throw' && Math.abs(entity.vx) > .22
		? Math.sign(entity.vx) : inputFacing;
	const height = entity.h;
	const legRoom = rig.legs ? height * .16 : 0;
	const scale = Math.min(entity.w * 2 / image.naturalWidth, (height - legRoom) / image.naturalHeight);
	const width = image.naturalWidth * scale;
	const bodyHeight = image.naturalHeight * scale;
	const stepping = pose === 'walk' || pose === 'run' || (pose === 'carry' && entity.onob);
	const swimming = pose === 'swim' || pose === 'climb';
	let stride = stepping ? Math.sin(entity.x / Math.max(3, height * .14)) * (pose === 'run' ? 1 : .62) : 0;
	if (swimming) stride = Math.sin(tick * .28);
	if (pose === 'slap') stride = Math.max(0, (entity.slapUntil - tick) / 12);
	if (pose === 'throw') stride = 1 - (tick - characterThrowPoses.get(entity)) / 12;
	const breathing = pose === 'idle' || (pose === 'float' && rig.hovering);
	const lift = stepping ? Math.abs(stride) * height * .022 : breathing ? Math.sin(tick * .09) * height * .012 : 0;
	const top = rig.hanging ? -height : -legRoom - bodyHeight - lift;
	const middle = top + bodyHeight / 2;
	const tilt = pose === 'run' ? .08 : swimming ? .12 : rig.hopping && pose === 'jump' ? -.09 : 0;
	const nativeFacing = rig.nativeFacing ?? 1;
	const point = ([x, y]) => [(x - .5) * width * nativeFacing, top + bodyHeight * y];
	const partSide = index => (index * 2 - 1) * nativeFacing;
	const cargo = active && entity.carry ? char[entity.carryObject] : null;
	const length = height * .21;
	const inkWidth = Math.max(.55, Math.min(width * .11, height * .036)) * (rig.limbSize ?? 1);

	context.save();
	context.scale(facing, 1);
	if (tilt) {
		context.translate(0, middle);
		context.rotate(tilt);
		context.translate(0, -middle);
	}
	context.fillStyle = context.strokeStyle = '#20212a';
	context.lineCap = context.lineJoin = 'round';
	context.lineWidth = inkWidth;

	if (rig.legs) for (const [index, hinge] of rig.legs.entries()) {
		const legPose = pose === 'carry' && !entity.onob ? 'carried' : pose;
		drawCharacterLeg(context, point(hinge), partSide(index), legPose, stride, length, inkWidth);
	}
	if (rig.arms && !cargo) for (const [index, hinge] of rig.arms.entries()) {
		drawCharacterArm(context, point(hinge), partSide(index), pose, stride, length);
	}
	context.save();
	context.scale(nativeFacing, 1);
	if (rig.rolling && active && entity.onob) {
		context.translate(0, middle);
		context.rotate(facing * entity.x / Math.max(1, width / 2));
		context.translate(0, -middle);
	}
	context.drawImage(image, -width / 2, top, width, bodyHeight);
	context.restore();

	if (entity.filled && entity.id === BOTTLE) {
		context.fillStyle = '#298bc488';
		context.beginPath();
		context.roundRect(-width * .42, top + bodyHeight * .58, width * .84, bodyHeight * .37, width * .08);
		context.fill();
	}
	context.fillStyle = '#20212a';
	if (rig.arms && cargo) for (const [index, hinge] of rig.arms.entries()) {
		const shoulder = point(hinge);
		const x = (cargo.x - entity.x) * facing + partSide(index) * cargo.w * .72;
		const y = cargo.y - entity.y - cargo.h * .31;
		// Reach the actual payload, including when its placement is constrained by terrain.
		const reach = Math.hypot(x - shoulder[0], y - shoulder[1]);
		const limit = Math.min(1, length * 3.2 / Math.max(1, reach));
		const grip = [inter(shoulder[0], x, limit), inter(shoulder[1], y, limit)];
		drawCharacterArm(context, shoulder, partSide(index), pose, stride, length, grip);
	}

	const faceSize = Math.min(width, bodyHeight) * .33;
	const blink = active && (tick + entity.id * 17) % 124 >= 119;
	context.fillStyle = context.strokeStyle = rig.ink ?? '#20212a';
	if (rig.eyes) drawCharacterEyes(context, point(rig.eyes), faceSize, blink, pose === 'still' ? 0 : .09);
	if (rig.mouth) {
		const worried = entity.expr === 1 || entity.fuseUntil || carried || (entity.deathTimer ?? 30) < 30;
		const open = active && entity.id !== TEARDROP && ((speaking && tick % 8 < 4) || pose === 'throw' || pose === 'fall');
		drawCharacterMouth(context, point(rig.mouth), faceSize, open ? 'open' : worried ? 'worried' : 'smile');
	}
	context.restore();
}
