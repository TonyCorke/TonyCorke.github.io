(function(root){
'use strict';
function matches(g,f){
 if(f.season && g.season!==f.season)return false;
 if(f.team && f.opponent){if(!((g.home===f.team&&g.away===f.opponent)||(g.away===f.team&&g.home===f.opponent)))return false;}
 else if(f.team && g.home!==f.team&&g.away!==f.team)return false;
 else if(f.opponent && g.home!==f.opponent&&g.away!==f.opponent)return false;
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
const api={matches,dayIndex,validate};if(typeof module!=='undefined')module.exports=api;else root.AFLCore=api;
})(typeof window!=='undefined'?window:globalThis);
