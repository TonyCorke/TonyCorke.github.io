(function(root){
'use strict';
const teamNames={'Sydney':'Sydney/South Melbourne','Sydney Swans':'Sydney/South Melbourne','South Melbourne':'Sydney/South Melbourne','Western Bulldogs':'W Bulldogs/Footscray','Footscray':'W Bulldogs/Footscray','Kangaroos':'North Melbourne','North Melbourne Kangaroos':'North Melbourne'};
function teamName(name){return teamNames[name]||name;}
function matches(g,f){
 const home=teamName(g.home),away=teamName(g.away),team=teamName(f.team),opponent=teamName(f.opponent);
 if(f.month&&Number(g.date.slice(5,7))!==Number(f.month))return false;
 if(f.day&&Number(g.date.slice(8,10))!==Number(f.day))return false;
 for(const [key,score] of [['winningScore',Math.max(g.hf[2],g.af[2])],['losingScore',Math.min(g.hf[2],g.af[2])]]){
  if(f[key]!==''&&f[key]!==undefined){if(g.hf[2]===g.af[2]||score!==Number(f[key]))return false;}
 }

 if(f.season && g.season!==f.season)return false;
 if(f.team && f.opponent){if(!((home===team&&away===opponent)||(away===team&&home===opponent)))return false;}
 else if(f.team && home!==team&&away!==team)return false;
 else if(f.opponent && home!==opponent&&away!==opponent)return false;
 if(f.stage==='final'&&!g.finalType || f.stage==='regular'&&g.finalType)return false;
 if(f.finalType&&g.finalType!==f.finalType)return false;
 for(const k of ['weekday','venue'])if(f[k]&&g[k]!==f[k])return false;
 for(const k of ['scorigami','fewerShots'])if(f[k]&&String(g[k])!==f[k])return false;
 for(let i=0;i<4;i++){
  const lo=f['m'+i+'min'],hi=f['m'+i+'max'];
  if((lo!==''&&lo!==undefined)||(hi!==''&&hi!==undefined)){
   if(g.margins[i]===null)return false;
   if(lo!==''&&lo!==undefined&&g.margins[i]<Number(lo))return false;
   if(hi!==''&&hi!==undefined&&g.margins[i]>Number(hi))return false;
  }
 }
 return true;
}
function dayIndex(date){const [y,m,d]=date.split('-').map(Number);return Math.round((Date.UTC(2000,m-1,d)-Date.UTC(2000,0,1))/86400000);}
function validate(f){for(let i=0;i<4;i++){let lo=f['m'+i+'min'],hi=f['m'+i+'max'];for(const v of [lo,hi])if(v!==''&&v!==undefined&&(!Number.isInteger(Number(v))||Number(v)<0))return 'Margins must be non-negative whole numbers.';if(lo!==''&&hi!==''&&Number(lo)>Number(hi))return 'Minimum margin cannot exceed maximum margin.';}return '';}
const api={matches,dayIndex,validate,teamName};if(typeof module!=='undefined')module.exports=api;else root.AFLCore=api;
})(typeof window!=='undefined'?window:globalThis);
