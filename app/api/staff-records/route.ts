import {type NextRequest} from 'next/server';
import {teamMember} from '../../../lib/supabase/server';
import {validateStaffPayload} from '../../../lib/staff-tracking';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function GET(){
 const member=await teamMember();if(!member)return Response.json({error:'Inloggen vereist.'},{status:401,headers});if(member.role!=='admin')return Response.json({error:'Alleen voor beheerders.'},{status:403,headers});
 const {data,error}=await member.client.from('staff_records').select('kind,id,payload,revision,updated_at').order('id');
 if(error)return Response.json({error:'Registraties konden niet worden geladen. Probeer opnieuw.'},{status:503,headers});return Response.json({records:data||[]},{headers});
}
export async function PUT(request:NextRequest){
 const member=await teamMember();if(!member)return Response.json({error:'Inloggen vereist.'},{status:401,headers});if(member.role!=='admin')return Response.json({error:'Alleen voor beheerders.'},{status:403,headers});
 if(request.headers.get('origin')!==request.nextUrl.origin)return Response.json({error:'Niet toegestaan.'},{status:403,headers});
 if(Number(request.headers.get('content-length')||0)>100000)return Response.json({error:'Registratie is te groot.'},{status:413,headers});
 let body;try{const raw=await request.text();if(raw.length>100000)return Response.json({error:'Registratie is te groot.'},{status:413,headers});body=JSON.parse(raw)}catch{return Response.json({error:'Ongeldige invoer.'},{status:400,headers})}
 const {kind,id,payload,revision}=body||{};if(!Number.isInteger(revision)||revision<0)return Response.json({error:'Ongeldige versie.'},{status:400,headers});
 const invalid=validateStaffPayload(kind,id,payload);if(invalid)return Response.json({error:invalid},{status:400,headers});
 const value={kind,id,payload,revision:revision+1,updated_by:member.user.id,updated_at:new Date().toISOString()};
 const result=revision===0?await member.client.from('staff_records').insert(value).select('kind,id,payload,revision,updated_at').single():await member.client.from('staff_records').update(value).eq('kind',kind).eq('id',id).eq('revision',revision).select('kind,id,payload,revision,updated_at').maybeSingle();
 if(result.error?.code==='23505'||(!result.error&&!result.data))return Response.json({error:'Deze registratie is op een ander apparaat gewijzigd. Herlaad de gegevens voordat je opnieuw bewerkt.'},{status:409,headers});
 if(result.error)return Response.json({error:'Opslaan is niet gelukt. Je invoer staat nog in beeld; probeer opnieuw.'},{status:503,headers});return Response.json({record:result.data},{headers});
}
