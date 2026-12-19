// Membership is written on the level's numeric death-count line before the
// legacy Split Door metadata. Existing level and pack formats stay readable.
const PACK_PATHS_PREFIX = '\tPATHS:';
let packPathMembership = [];

function packRouteKey(sourceTitle, x, y, character) {
	return JSON.stringify([sourceTitle.trim(), x, y, character]);
}

function packSharedKey(title) {
	return 'shared:' + title.trim();
}

function readPackPathMembership(line) {
	const start = line?.indexOf(PACK_PATHS_PREFIX) ?? -1;
	if (start < 0) return [];
	const end = line.indexOf(SPLIT_ROUTES_PREFIX, start);
	try {
		const parsed = JSON.parse(line.slice(start + PACK_PATHS_PREFIX.length, end < 0 ? undefined : end));
		return Array.isArray(parsed) ? [...new Set(parsed.filter(key => typeof key === 'string' && key))] : [];
	} catch {
		return [];
	}
}

function writePackPathMembership(data, keys) {
	if (!keys?.length && !data.includes(PACK_PATHS_PREFIX)) return data;
	return data.replace(/(^|\n)(\d+)([^\r\n]*)(\r?\n)*$/, (_, newline, deaths, rest, ending) => {
		const idx = rest.indexOf(SPLIT_ROUTES_PREFIX);
		const doors = idx < 0 ? '' : rest.slice(idx);
		const entityFormat = rest.includes(UPDATE2_ENTITY_FORMAT) ? UPDATE2_ENTITY_FORMAT : '';
		const membership = keys?.length ? PACK_PATHS_PREFIX + JSON.stringify(keys) : '';
		return newline + deaths + entityFormat + batch3MetadataPart(rest) + membership + doors + (ending ?? '\r\n');
	});
}

function appendPackPathLevels(path, memberships, routeKey, sharedKey) {
	if (!path || !memberships.some(keys => keys?.length)) return path;
	const extended = (start, end, key, required) => {
		const result = memberships.flatMap((keys, level) => {
			if (level === path.source) return [];
			if (level === required) return [level];
			if (keys?.length) return key && keys.includes(key) ? [level] : [];
			return level >= start && level < end ? [level] : [];
		});
		return required === undefined ? result :
			[required, ...result.filter(level => level !== required)];
	};
	const sharedLevels = extended(path.reunion, path.reunionEnd, sharedKey, path.reunion);
	const branchLevels = extended(path.start, path.end, routeKey, path.start)
		.filter(level => !sharedLevels.includes(level));
	return {...path, branchLevels, sharedLevels};
}

function nextPackDestination(level, path) {
	if (path?.branchLevels) {
		const sequence = [...path.branchLevels, ...path.sharedLevels];
		return sequence[sequence.indexOf(level) + 1] ?? levelCount;
	}
	if (path) {
		return isOnBranch(level, path) && level + 1 === path.end && path.reunion !== undefined ?
			path.reunion : level + 1;
	}
	let next = level + 1;
	while (next < levelCount && packPathMembership[next]?.length) next++;
	return next;
}

function getSavedPackLevelData(pack) {
	return pack.levels.map(id => {
		const level = lcSavedLevels['l' + id];
		return {...level, data: writePackPathMembership(level.data, pack.pathMembership?.[id])};
	});
}

function readPackedLevelStrings(text) {
	const lines = text.replace(/\r/g, '').split('\n');
	const parsed = [];
	for (let index = 0; index < lines.length;) {
		const title = lines[index++];
		if (!title.trim() || title === 'loadedLevels=') continue;
		const rowStart = index - 1;
		const [width, height, count, bg, format] = (lines[index++] ?? '').split(',');
		const stride = format === 'H' ? 2 : 1;
		if (!/^\d+$/.test(width) || !/^\d+$/.test(height) || !/^\d+$/.test(count) ||
			!/^\d+$/.test(bg) || +width < 1 || +height < 1 || +count > 50 ||
			!['H', 'L'].includes(format) || !imgBgs[Number(bg)]) throw Error('Invalid level header for ' + title + '.');
		const terrainEnd = index + Number(height);
		if (terrainEnd > lines.length || lines.slice(index, terrainEnd).some(row => row.length !== Number(width) * stride))
			throw Error('Invalid terrain rows for ' + title + '.');
		for (const row of lines.slice(index, terrainEnd)) {
			for (let col = 0; col < row.length; col += stride) {
				const tile = stride === 2 ? 111 * tileIDFromChar(row.charCodeAt(col)) +
					tileIDFromChar(row.charCodeAt(col + 1)) : tileIDFromChar(row.charCodeAt(col));
				if (!blockProperties[tile]) throw Error('Unknown terrain tile in ' + title + '.');
			}
		}
		const castEnd = terrainEnd + Number(count);
		const entityFormat = lines[castEnd + 1 + Number(lines[castEnd])] ?? '';
		if (castEnd > lines.length || lines.slice(terrainEnd, castEnd).some(line => {
			const [id, x, y, info] = line.split(',');
			const [state, motion] = (info ?? '').split(' ');
			const resolved = resolveUpdate2EntityId(Number(id), Number(state), entityFormat);
			return !charD[resolved]?.[7] || !/^-?\d+\.\d{2}$/.test(x) || !/^-?\d+\.\d{2}$/.test(y) ||
				!/^(0[3-9]|10)$/.test(state) || (['03', '04'].includes(state) && !/^\d{2}[0123]{2,}$/.test(motion));
		})) throw Error('Invalid character data for ' + title + '.');
		const dialogue = lines[castEnd];
		if (!/^\d+$/.test(dialogue)) throw Error('Invalid dialogue count for ' + title + '.');
		index = castEnd + 1 + Number(dialogue);
		if (!/^\d+/.test(lines[index] ?? '')) throw Error('Missing death count for ' + title + '.');
		parsed.push({title, data:'\r\n' + lines.slice(rowStart, index + 1).join('\r\n') + '\r\n',
			paths:readPackPathMembership(lines[index])});
		index++;
	}
	if (!parsed.length) throw Error('Paste the exported text for a level pack.');
	return parsed;
}

function importSavedPack(text, title) {
	const imported = readPackedLevelStrings(text);
	getSavedLevels();
	getSavedLevelpacks();
	const id = Number(nextLevelpackId++);
	const pack = {id, title:title.trim() || imported[0].title, levels:[], pathMembership:{}, description:''};
	for (const {title:levelTitle, data, paths} of imported) {
		const levelId = Number(nextLevelId++);
		lcSavedLevels['l' + levelId] = {id:levelId, title:levelTitle, description:'', data:writePackPathMembership(data)};
		pack.levels.push(levelId);
		if (paths.length) pack.pathMembership[levelId] = paths;
	}
	lcSavedLevelpacks['l' + id] = pack;
	saveMyLevels();
	saveMyLevelpacks();
	openMyLevelpack(id);
	return pack;
}

function openPackImporter() {
	const dialog = document.getElementById('pack-importer');
	const form = dialog.querySelector('form');
	form.reset();
	form.querySelector('[role="alert"]').textContent = '';
	form.onsubmit = event => {
		event.preventDefault();
		try {
			importSavedPack(form.elements.data.value, form.elements.title.value);
			dialog.close();
		} catch (error) {
			form.querySelector('[role="alert"]').textContent = error.message;
		}
	};
	showGameDialog(dialog);
}
