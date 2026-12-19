'use strict';
// Run from the repository root with node tools/test-batch3.cjs.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const dummyDOM = {getElementById: () => ({open:false})};
const context = vm.createContext({fs, console, assert, URLSearchParams, Path2D:class{}, Audio:class{addEventListener(){}}, atob, btoa, structuredClone,
	document:dummyDOM, window:{localStorage:{getItem:()=>null,setItem(){}},location:{href:'https://example.test',hostname:'example.test'},performance},navigator:{clipboard:{}}});
const source = fs.readFileSync('5b.js','utf8');
for (const [,file] of fs.readFileSync('index.html','utf8').matchAll(/<script src="([^?]+)\?[^"]+"/g))
	vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
const start=source.indexOf('if (_keysDown[32] && !isBug(char[control])');
const end=source.indexOf('else char[control].landTimer = 80;',start)+'else char[control].landTimer = 80;'.length;
vm.runInContext('const normalJumpInput = () => {\n'+source.slice(start,end)+'\n};',context);
vm.runInContext(`
function unit(id,x=120,y=240,role=10){
	const [w,h,weight,h2,friction,,heat,,arms]=charD[id];
	return new Character(id,x,y,x,y,role,w,h,weight,weight,h2,friction,heat,arms,0);
}
const noop=()=>{};
const graphic={width:30,height:30};
const paint=new Proxy({},{get:(o,k)=>o[k]??noop,set:(o,k,v)=>(o[k]=v,true)});
osc1={};osc2={};osc4={};osc3={};osc5={};osctx1=osctx2=osctx3=osctx4=osctx5=ctx=paint;
pixelRatio=1;
imgBgs.fill(graphic);
svgLevers.fill(graphic);svgTileBorders.fill(graphic);svgShadows.fill(graphic);
for(let i=0;i<blockProperties.length;i++){svgTiles[i]=graphic;svgTilesVB[i]=[0,0,30,30];}
function grid(...entities){
	char=entities;charCount=entities.length;charCount2=char.filter(c=>c.charState===10||c.charState===9).length;
	control=0;
	charDepths=new Array(2*(charCount+1)).fill(-1);
	char.forEach((_,i)=>charDepths[2*i]=i);
	doorLightFade=[];doorLightFadeDire=[];
	levelWidth=16;levelHeight=12;
	copyLevel(Array.from({length:levelHeight},()=>new Array(levelWidth).fill(0)));
	activeBatch3Level=emptyBatch3Level();crumblingTiles.clear();
	levelTimer=0;cutScene=0;recover=false;charsAtEnd=0;
}
function fixture(name,test){test();console.log('PASS '+name);}
const measurement = (entity) => {
	grid(entity);
	entity.onob = true;
	_keysDown[32]=true;
	normalJumpInput();
	const initial=entity.y;
	let peak=initial;
	for(let i=0;i<60;i++){
		entity.applyForces(entity.weight2,true,jumpPower*.7);
		entity.charMove();
		peak=Math.min(peak,entity.y);
	}
	return (initial-peak)/TILE_SIZE;
};
for(const [id,name,height,width,speed,jump,,arms] of batch3Specs) {
	fixture(name+' stats, jump, and model', () => {
		const entity=unit(id);
		assert.equal(entity.w,id===LIY?charD[1][0]:width*15);
		assert.equal(entity.h,id===LIY?charD[1][1]:height*30);
		assert.equal(characterMovePower(entity),speed);
		assert.equal(entity.hasArms,arms);
		assert.ok(Math.abs(measurement(entity)-(jump??measurement(unit(1))))<1e-7);
		const svg=fs.readFileSync('visuals/characters/batch3/'+name.toLowerCase().replaceAll(' ','-')+'.svg','utf8');
		const [, , naturalWidth,naturalHeight]=svg.match(/viewBox="([^"]+)"/)[1].split(/[ ,]+/).map(Number);
		let body;
		const draw=Object.create(paint);
		Object.defineProperty(draw,'drawImage',{value:(image,x,y,w,h)=>body=[w,h]});
		drawModularCharacter(draw,entity,{naturalWidth,naturalHeight},14,true,false,false);
		assert.ok(Math.abs(body[0]/body[1]-naturalWidth/naturalHeight)<1e-9);
	});
}
fixture('David and Dora reach 3.5 blocks',()=>[DORA,DAVID].forEach(id=>assert.ok(Math.abs(measurement(unit(id))-3.5)<1e-9)));
fixture('Shift edge, repeat suppression, X and Z',()=>{
	const marker=unit(MARKER);
	grid(marker,unit(1,230));
	menuScreen=3;
	const key=(key,keyCode,repeat=false)=>({code:key==='Shift'?'ShiftLeft':'Key'+key.toUpperCase(),key,keyCode,repeat,preventDefault:noop});
	const capCount=()=>char.filter(entity=>entity.id===MARKER_CAP).length;
	keydown(key('x',88));
	assert.equal(capCount(),0);
	keydown(key('Shift',16));
	assert.equal(capCount(),1);
	assert.equal(char[0].h,60);
	assert.equal(char[0].w,13.5);
	assert.equal(char[2].charState,6);
	keydown(key('Shift',16,true));
	keyup(key('Shift',16));
	keydown(key('Shift',16));
	assert.equal(capCount(),1);
	keyup(key('Shift',16));
	keydown(key('z',90));
	assert.equal(_keysDown[90],true);
});
fixture('Rocky eats, makes one acid charge, and breaks only designated terrain',()=>{
	const rocky=unit(ROCKY), meal=unit(1,140), foe=unit(NEEDLE,190,240,ENEMY_STATE);
	grid(rocky,meal,foe);
	assert.ok(activateBatch3Ability(0));assert.equal(rocky.acidCharges,1);
	assert.equal(meal.pcharState,10);
	thisLevel[7][5]=BREAKABLE_GROUND;
	thisLevel[7][6]=1;
	assert.ok(activateBatch3Ability(0));assert.equal(rocky.acidCharges,0);
	assert.equal(thisLevel[7][5],0);assert.equal(thisLevel[7][6],1);
});
fixture('Barf Bag water bonuses and infection use distinct liquids',()=>{
	const bag=unit(BARF_BAG), book=unit(1,140);
	grid(bag,book);
	bag.submerged=2;
	assert.equal(characterMovePower(bag),1.1);
	assert.equal(characterJumpVelocity(bag),jumpVelocityForHeight(105,bag.weight));
	bag.carryObject=1;
	charThrow(0);
	assert.equal(book.vy,-15);
	thisLevel[7][4]=103;
	updateBatch3Characters();
	assert.equal(bag.charState,10);
	thisLevel[7][4]=BATCH3_CONTAMINATED_LAVA;
	updateBatch3Characters();
	assert.equal(bag.charState,ENEMY_STATE);
	assert.equal(control,1);
	updateEnemyContacts();
	assert.equal(book.charState,ENEMY_STATE);
});
fixture('Needle slap and heat limits',()=>{
	const needle=unit(NEEDLE), book=unit(1,140);
	grid(needle,book);
	activateBatch3Ability(0);
	assert.ok(book.vx>0&&book.vy<0);
	thisLevel[7][4]=15;
	for(let i=0;i<479;i++) updateBatch3Characters();
	assert.equal(needle.deathTimer,30);
	updateBatch3Characters();
	assert.ok(needle.deathTimer<30);
	const snow=unit(SNOWBALL);
	grid(snow);thisLevel[7][4]=15;
	for(let i=0;i<119;i++) updateBatch3Characters();
	assert.equal(snow.deathTimer,30);
	updateBatch3Characters();assert.ok(snow.deathTimer<30);
});
fixture('Fanny wind strengths and recovery access',()=>{
	const fan=unit(FANNY), light=unit(LEAFY,152), equal=unit(1,180), heavy=unit(SNOWBALL,215);
	grid(fan,light,equal,heavy);
	activateBatch3Ability(0);updateBatch3Characters();[light,equal,heavy].forEach(applyBatch3Wind);
	assert.deepEqual([light.vx,equal.vx,heavy.vx].map(x=>+x.toFixed(2)),[4.96,3.72,2.48]);
	assert.ok(canOperateHPRC(unit(GOLF_BALL)));
	assert.ok(canOperateHPRC(unit(TENNIS_BALL)));
	assert.ok(!canOperateHPRC(unit(EIGHT_BALL)));
});
fixture('Crumbling timing, glass threshold and per-character gate collision',()=>{
	const book=unit(1,135,240),snow=unit(SNOWBALL,135,240);
	grid(book,snow);
	thisLevel[8][4]=BATCH3_CRUMBLING;
	batch3Landing(book,240);
	levelTimer=CRUMBLE_TICKS-1;
	tickBatch3Terrain();assert.equal(thisLevel[8][4],BATCH3_CRUMBLING);
	levelTimer++;tickBatch3Terrain();assert.equal(thisLevel[8][4],0);
	thisLevel[8][4]=BATCH3_GLASS;
	book.vy=snow.vy=3;
	batch3Landing(book,240);assert.equal(thisLevel[8][4],BATCH3_GLASS);
	batch3Landing(snow,240);assert.equal(thisLevel[8][4],0);
	thisLevel[7][5]=BATCH3_GATE;
	activeBatch3Level.gates['5,7']=[1];
	assert.ok(!horizontalProp(0,1,3,136,240));
	assert.ok(horizontalProp(1,1,3,106,240));
});
fixture('Numbered dialogues start independently and recruit configured characters',()=>{
	const book=unit(1,120,240),dora=unit(DORA,210,240,9),liy=unit(LIY,260,240,9);
	grid(book,dora,liy);
	legacyDialogue=[[],[],[]];triggeredDialogues.clear();activeDialogueId=null;
	activeBatch3Level.dialogues={2:{lines:[{char:99,face:2,text:'Second'}],recruits:[1]},3:{lines:[{char:99,face:2,text:'Third'}],recruits:[2]}};
	thisLevel[7][4]=BATCH3_FIRST_DIALOGUE+1;thisLevel[7][8]=BATCH3_FIRST_DIALOGUE+2;
	tickNumberedDialogue();assert.equal(activeDialogueId,2);assert.equal(cLevelDialogueText[0],'Second');
	endCutScene();assert.equal(dora.charState,10);assert.equal(liy.charState,9);
	cutScene=3;tickNumberedDialogue();assert.equal(activeDialogueId,null);
	book.x=255;tickNumberedDialogue();assert.equal(activeDialogueId,3);
	endCutScene();assert.equal(liy.charState,10);
});
fixture('Bell wraps and holds her path when fixed or switch terrain obstructs the string',()=>{
	const bell=unit(BELL,100,218);
	grid(bell);
	thisLevel[3][4]=1;thisLevel[4][4]=1;
	moveBell(bell);
	assert.equal(bell.rope.length,2);
	for(let frame=0;frame<15;frame++){
		bell.vx=3;bell.vy=0;
		moveBell(bell);bell.x+=bell.vx;
		assert.ok(ropePathClear(bell.rope));
	}
	assert.ok(bell.rope.length>2);
	assert.ok(bell.x>120);
	const bends=bell.rope.slice(1,-1).filter(point=>point[1]>=90&&point[1]<=150);
	assert.ok(bends.every(([x])=>x<120));
	thisLevel[2].fill(31);
	bell.vx=3;moveBell(bell);
	assert.equal(bell.vx,0);assert.equal(bell.rope,null);assert.ok(bell.blockedRope);
	thisLevel[2].fill(33);
	for(let frame=0;frame<16;frame++){bell.vx=-3;bell.vy=0;moveBell(bell);bell.x+=bell.vx;}
	assert.equal(bell.rope.length,2);
	thisLevel[2][3]=3;
	checkDeath(0);
	assert.equal(bell.deathTimer,30);
});
fixture('Original 53 levels and metadata round trip through packs and Split routes',()=>{
	levelsString=fs.readFileSync('data/levels.txt','utf8');loadLevels();playMode=0;
	for(currentLevel=0;currentLevel<levelCount;currentLevel++){resetLevel();assert.equal(char[control].charState,10);}
	assert.equal(levelCount,53);
	grid(unit(LIY,60,90));
	editorLegacyDialogue=[];editorDialogueId=0;myLevelDialogue=[[],[],[]];
	myLevel=[null,thisLevel,null];
	myLevelChars=[null,[[LIY,2,3,10]]];
	myLevelInfo={name:'Fixture'};myLevelNecessaryDeaths=0;selectedBg=0;
	thisLevel[0][0]=SPLIT_DOOR;
	thisLevel[0][1]=BATCH3_FIRST_DIALOGUE;
	editorSplitRoutes=[null,[{x:0,y:0,routes:[{character:LIY,destination:'Other'}]}]];
	editorBatch3[1]=emptyBatch3Level();
	editorBatch3[1].dialogues[1]={lines:[{char:0,face:2,text:'One'}],recruits:[]};
	const packed=writePackPathMembership(generateLevelString(),['test path']);
	const destination=generateLevelString().replace('Fixture','Other');
	const levelsParsed=readPackedLevelStrings(packed+destination);
	loadLevelpack(levelsParsed);
	assert.equal(packBatch3[0].dialogues[1].lines[0].text,'One');
	assert.equal(splitDoorRoutesByLevel[0][0].routes[0].destination,'Other');
	assert.equal(packPathMembership[0][0],'test path');
	assert.equal(startLocations[0][0][0],LIY);
	playingLevelpack=true;
	currentLevel=0;
	resetLevel();
	char[control].x=char[control].y=15;
	wipeTimer=0;
	updateSplitDoor();
	assert.equal(pendingSplitRoute.character,LIY);
	assert.equal(pendingSplitRoute.start,1);
});
`,context,{filename:'batch3 fixtures'});
