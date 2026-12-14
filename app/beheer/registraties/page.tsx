import {redirect} from 'next/navigation';
import {teamMember} from '../../../lib/supabase/server';
export const dynamic='force-dynamic';
export default async function Page(){const member=await teamMember();if(!member)redirect('/login');if(member.role!=='admin')redirect('/');redirect('/?tab=Registraties')}
