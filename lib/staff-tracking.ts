export type TrackingPlayer={id:string;name:string;number:string};
export type Absence='afgemeld'|'geblesseerd'|'ongeoorloofd';
export type Training={date:string;cancelled:boolean;players:TrackingPlayer[];exceptions:Record<string,{status:Absence;note:string}>};
export type Swap={out:string;in:string};
export type SwitchBlock={id:string;minute:number;swaps:Swap[]};
export type MatchPlan={matchId:string;date:string;opponent:string;kind:string;phase:string;duration:number;players:TrackingPlayer[];roles:Record<string,'basis'|'bank'|'afwezig'|'geblesseerd'>;blocks:SwitchBlock[];finalized:boolean};
export type StaffRow={kind:'training'|'match';id:string;payload:Training|MatchPlan;revision:number;updated_at?:string};
export const trainingStart='2027-01-04',seasonEnd='2027-06-30';
export function amsterdamToday(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'})}
export function validDate(s:unknown):s is string{return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s}
export function trainingDates(from=trainingStart,to=seasonEnd){const dates:string[]=[];if(!validDate(from)||!validDate(to))return dates;for(let d=new Date(from+'T12:00:00Z');d.toISOString().slice(0,10)<=to;d.setUTCDate(d.getUTCDate()+1)){if([1,3].includes(d.getUTCDay()))dates.push(d.toISOString().slice(0,10));if(dates.length>500)break}return dates}
export function trainingStatus(t:Training,id:string){return t.exceptions[id]?.status||'aanwezig'}
export function attendanceTotals(players:TrackingPlayer[],sessions:Training[],today:string){return players.map(p=>{const eligible=sessions.filter(t=>!t.cancelled&&t.date<=today&&t.players.some(x=>x.id===p.id));const count=(status:string)=>eligible.filter(t=>trainingStatus(t,p.id)===status).length;return {...p,total:eligible.length,present:count('aanwezig'),excused:count('afgemeld'),injured:count('geblesseerd'),unexcused:count('ongeoorloofd'),percent:eligible.length?Math.round(count('aanwezig')/eligible.length*100):null}})}
export function calculateMinutes(plan:MatchPlan){
 const errors:string[]=[];const intervals:Record<string,[number,number][]>={};const on=new Set<string>();const entered=new Map<string,number>();const ids=new Set(plan.players.map(p=>p.id));const names=new Map(plan.players.map(p=>[p.id,p.name]));
 for(const p of plan.players){intervals[p.id]=[];if(plan.roles[p.id]==='basis'){on.add(p.id);entered.set(p.id,0)}}
 if(!Number.isInteger(plan.duration)||plan.duration<1||plan.duration>160)errors.push('Kies een wedstrijdduur tussen 1 en 160 minuten.');
 if(on.size>11)errors.push('Er kunnen maximaal 11 spelers in de basis staan.');
 const moments=new Set<number>();
 for(const b of [...plan.blocks].sort((a,b)=>a.minute-b.minute)){
  if(!Number.isInteger(b.minute)||b.minute<0||b.minute>plan.duration){errors.push('Een wisselmoment valt buiten de wedstrijdduur.');continue}
  if(moments.has(b.minute)){errors.push('Voeg wissels op dezelfde minuut samen in één wisselblok.');continue}moments.add(b.minute);
  const outs=b.swaps.map(s=>s.out),ins=b.swaps.map(s=>s.in);let valid=true;
  if(!outs.length||new Set(outs).size!==outs.length||new Set(ins).size!==ins.length){errors.push(`Minuut ${b.minute}: selecteer iedere speler maximaal één keer.`);valid=false}
  for(const s of b.swaps){if(!ids.has(s.out)||!ids.has(s.in)||s.out===s.in){errors.push(`Minuut ${b.minute}: kies twee verschillende spelers.`);valid=false;continue}if(!on.has(s.out)){errors.push(`Minuut ${b.minute}: ${names.get(s.out)} staat niet in het veld.`);valid=false}if(on.has(s.in)||['afwezig','geblesseerd'].includes(plan.roles[s.in])){errors.push(`Minuut ${b.minute}: ${names.get(s.in)} kan niet invallen.`);valid=false}}
  if(!valid)continue;
  for(const id of outs){const begin=entered.get(id)!;if(b.minute>begin)intervals[id].push([begin,b.minute]);on.delete(id);entered.delete(id)}
  for(const id of ins){on.add(id);entered.set(id,b.minute)}
 }
 for(const id of on){const begin=entered.get(id)!;if(plan.duration>begin)intervals[id].push([begin,plan.duration])}
 if(plan.finalized&&Object.values(plan.roles).filter(r=>r==='basis').length!==11)errors.push('Kies 11 basisspelers voordat je de minuten definitief maakt.');
 return {errors:[...new Set(errors)],rows:plan.players.map(p=>({...p,role:plan.roles[p.id],intervals:intervals[p.id]||[],minutes:(intervals[p.id]||[]).reduce((n,[a,b])=>n+b-a,0)})),onField:[...on]};
}
const idOk=(x:unknown):x is string=>typeof x==='string'&&/^[a-zA-Z0-9-]{1,120}$/.test(x);
export function validateStaffPayload(kind:unknown,id:unknown,input:unknown,today=amsterdamToday()):string|null{
 if(!idOk(id)||!input||typeof input!=='object')return 'Ongeldige registratie.';
 const p=input as Record<string,unknown>;if(!validDate(p.date))return 'Ongeldige datum.';
 if(p.date<'2026-07-01'||p.date>'2028-06-30')return 'Datum valt buiten de ondersteunde seizoenen.';
 if(!Array.isArray(p.players)||p.players.length<1||p.players.length>60)return 'Ongeldige spelerslijst.';
 const players=p.players as TrackingPlayer[];
 if(players.some(x=>!x||!idOk(x.id)||typeof x.name!=='string'||!x.name.trim()||x.name.length>100||typeof x.number!=='string'||x.number.length>8)||new Set(players.map(x=>x.id)).size!==players.length)return 'Ongeldige of dubbele speler.';
 const ids=new Set(players.map(x=>x.id));
 if(kind==='training'){
  if(id!==p.date||typeof p.cancelled!=='boolean'||!p.exceptions||typeof p.exceptions!=='object'||Array.isArray(p.exceptions))return 'Ongeldige training.';
  for(const [key,val] of Object.entries(p.exceptions)){const v=val as {status?:string;note?:string};if(!ids.has(key)||!v||!['afgemeld','geblesseerd','ongeoorloofd'].includes(v.status||'')||typeof v.note!=='string'||v.note.length>300)return 'Ongeldige afwezigheid.'}return null;
 }
 if(kind!=='match'||p.matchId!==id||typeof p.opponent!=='string'||p.opponent.length>180||typeof p.kind!=='string'||p.kind.length>40||typeof p.phase!=='string'||p.phase.length>10||typeof p.finalized!=='boolean')return 'Ongeldige wedstrijd.';
 if(!p.roles||typeof p.roles!=='object'||Array.isArray(p.roles)||Object.keys(p.roles).length!==players.length||Object.entries(p.roles).some(([k,v])=>!ids.has(k)||!['basis','bank','afwezig','geblesseerd'].includes(String(v))))return 'Vul de wedstrijdselectie in.';
 if(!Array.isArray(p.blocks)||p.blocks.length>80||p.blocks.some(b=>!b||!idOk(b.id)||!Array.isArray(b.swaps)||b.swaps.length<1||b.swaps.length>11||b.swaps.some((s:Swap)=>!s||!idOk(s.out)||!idOk(s.in)))||new Set(p.blocks.map(b=>b.id)).size!==p.blocks.length)return 'Ongeldige wisselblokken.';
 if(p.finalized&&p.date>today)return 'Een toekomstige wedstrijd kan alleen als concept worden opgeslagen.';
 return calculateMinutes(input as MatchPlan).errors[0]||null;
}

/** Team immediately BEFORE a minute's substitutions. An edited block never applies to itself. */
export function substitutionState(plan:MatchPlan,minute:number,editingId:string|null=null){
 const prefix=plan.blocks.filter(b=>b.id!==editingId&&b.minute<minute);
 const result=calculateMinutes({...plan,blocks:prefix,finalized:false});
 const errors=[...result.errors];
 if(!Number.isInteger(minute)||minute<0||minute>plan.duration)errors.push('Kies een wisselminuut binnen de wedstrijdduur.');
 const active=new Set(result.onField);
 const eligible=plan.players.filter(p=>plan.roles[p.id]==='basis'||plan.roles[p.id]==='bank');
 return {field:eligible.filter(p=>active.has(p.id)),bench:eligible.filter(p=>!active.has(p.id)),errors:[...new Set(errors)]};
}
export function substitutionOptions(state:ReturnType<typeof substitutionState>,pairs:Swap[],index:number,key:'out'|'in'){
 const chosen=new Set(pairs.filter((_,i)=>i!==index).map(p=>p[key]).filter(Boolean));
 return (key==='out'?state.field:state.bench).filter(p=>!chosen.has(p.id));
}
/** Clear only pending selections that no longer fit the selected minute; saved blocks stay untouched. */
export function normalizePendingSwaps(state:ReturnType<typeof substitutionState>,pairs:Swap[]):Swap[]{
 const field=new Set(state.field.map(p=>p.id)),bench=new Set(state.bench.map(p=>p.id)),outs=new Set<string>(),ins=new Set<string>();
 return pairs.map(p=>{const out=field.has(p.out)&&!outs.has(p.out)?p.out:'';const into=bench.has(p.in)&&!ins.has(p.in)?p.in:'';if(out)outs.add(out);if(into)ins.add(into);return {out,in:into}});
}
