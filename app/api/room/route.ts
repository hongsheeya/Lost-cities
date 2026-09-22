import {env} from 'cloudflare:workers';
import {databaseStore,handleRoom} from '../../../server/rooms';
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store','Content-Type':'application/json'};
 try{
  const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return Response.json({error:'허용되지 않은 요청입니다.'},{status:403,headers});
  const text=await request.text();if(text.length>2048)return Response.json({error:'요청이 너무 큽니다.'},{status:413,headers});
  const data=JSON.parse(text);if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('잘못된 요청입니다.');
  const db=(env as unknown as {DB:D1Database}).DB;
  if(!db)return Response.json({error:'온라인 서버를 준비하고 있습니다. 잠시 후 다시 시도해 주세요.'},{status:503,headers});
  return Response.json(await handleRoom(databaseStore(db),data,request.headers.get('authorization')?.replace(/^Bearer /,'')??'',request.signal),{headers});
 }catch(e){const msg=e instanceof Error?e.message:'요청을 처리할 수 없습니다.';const internal=/D1|SQLITE|database|JSON|Unexpected/.test(msg);if(internal)console.error('Room request failed',msg);return Response.json({error:internal?'서버 연결에 문제가 있습니다. 다시 시도해 주세요.':msg},{status:400,headers});}
}
