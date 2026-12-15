const assert=require('node:assert/strict');
const fs=require('node:fs');
const {matches,dayIndex,validate}=require('../afl-calendar/core.js');
const games=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../afl-calendar/data.json'),'utf8')).games;
const g=games.find(g=>g.comp==='M'&&g.year===2025&&g.finalType==='Grand Final');
assert.ok(g);
assert.equal(matches(g,{team:g.home,opponent:g.away}),true);
assert.equal(matches(g,{team:g.away,opponent:g.home}),true);
assert.equal(matches(g,{team:g.home,opponent:g.home}),false);
assert.equal(matches(g,{stage:'regular'}),false);
assert.equal(matches(g,{stage:'final',finalType:'Grand Final',season:'2025',weekday:g.weekday,venue:g.venue}),true);
assert.equal(matches(g,{finalType:'Preliminary Final'}),false);
for(let i=0;i<4;i++){
 assert.equal(matches(g,{['m'+i+'min']:String(g.margins[i]),['m'+i+'max']:String(g.margins[i])}),true);
 assert.equal(matches(g,{['m'+i+'max']:String(g.margins[i]-1)}),false);
 assert.equal(matches({...g,margins:[null,null,null,null]},{['m'+i+'min']:'0'}),false);
}
assert.equal(matches(g,{scorigami:String(g.scorigami),fewerShots:String(g.fewerShots)}),true);
assert.equal(matches({...g,fewerShots:null},{fewerShots:'false'}),false);
assert.equal(matches({...g,fewerShots:null},{fewerShots:'null'}),true);
assert.equal(dayIndex('2024-02-29'),59);assert.equal(dayIndex('2023-03-01'),60);
assert.equal(dayIndex('1897-12-31'),365);
assert.ok(validate({m0min:'10',m0max:'2'}));assert.ok(validate({m0min:'-1'}));assert.ok(validate({m0min:'1.5'}));
assert.equal(validate({m0min:'0',m0max:'0'}),'');
assert.equal(new Set(games.map(g=>g.id)).size,games.length);
for(const g of games){
 assert.equal(g.hf[0]*6+g.hf[1],g.hf[2]);assert.equal(g.af[0]*6+g.af[1],g.af[2]);
 assert.equal(g.margins[0],Math.abs(g.hf[2]-g.af[2]));
 for(let i=0;i<3;i++)if(g.hq[i]&&g.aq[i])assert.equal(g.margins[i+1],Math.abs(g.hq[i][2]-g.aq[i][2]));
}
assert.ok(games.some(g=>g.season==='2022 S6'));assert.ok(games.some(g=>g.season==='2022 S7'));
console.log('Passed: filter combinations, home/away reversal, inclusive margins, missing data, draw handling, leap-day mapping, validation and all '+games.length+' score records.');

// Historical club aliases apply in either home/away position and in both filters.
const {teamName}=require('../afl-calendar/core.js');
for(const [a,b,name] of [['Sydney','South Melbourne','Sydney/South Melbourne'],['Western Bulldogs','Footscray','W Bulldogs/Footscray'],['North Melbourne','Kangaroos','North Melbourne']]){
 for(const alias of [a,b]){
  assert.equal(teamName(alias),name);
  assert.equal(matches({...g,home:alias,away:'Carlton'},{team:name,opponent:'Carlton'}),true);
  assert.equal(matches({...g,home:'Carlton',away:alias},{team:'Carlton',opponent:name}),true);
 }
}
assert.equal(matches(g,{}),true);
assert.equal(matches(g,{month:g.date.slice(5,7),day:g.date.slice(8,10)}),true);
assert.equal(matches(g,{month:'1'}),false);
assert.equal(matches(g,{day:'32'}),false);
assert.equal(matches(g,{winningScore:String(Math.max(g.hf[2],g.af[2])),losingScore:String(Math.min(g.hf[2],g.af[2]))}),true);
assert.equal(matches(g,{winningScore:'0'}),false);
const draw={...g,hf:[1,0,6],af:[1,0,6]};
assert.equal(matches(draw,{}),true);
assert.equal(matches(draw,{winningScore:'6'}),false);
assert.equal(matches(draw,{losingScore:'6'}),false);
assert.equal(matches({...g,hf:[0,0,0],af:[1,0,6]},{winningScore:'6',losingScore:'0'}),true);
console.log('Passed: historical team aliases, month/day and winning/losing score filters, draws and zero scores.');

assert.equal(teamName('Sydney Swans'),'Sydney/South Melbourne');
assert.equal(teamName('North Melbourne Kangaroos'),'North Melbourne');
