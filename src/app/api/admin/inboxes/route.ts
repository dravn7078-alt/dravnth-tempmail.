import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { isAdminRequest } from "@/lib/admin-auth";
export const runtime="nodejs";
export async function GET(req:Request) {
 if(!isAdminRequest(req)) return NextResponse.json({error:"Unauthorized"},{status:401});
 const url=new URL(req.url); const offset=Math.max(0,Number(url.searchParams.get("offset")||0)||0); const limit=Math.min(100,Math.max(1,Number(url.searchParams.get("limit")||100)||100));
 const {data,error,count}=await getSupabase().from("temporary_inboxes").select("id,address,status,created_at,expires_at,source,created_ip,device_info",{count:"exact"}).order("created_at",{ascending:false}).range(offset,offset+limit-1);
 if(error) return NextResponse.json({error:"Gagal mengambil log"},{status:500});
 return NextResponse.json({inboxes:data||[],total:count||0,offset,limit});
}
export async function DELETE(req:Request) {
 if(!isAdminRequest(req)) return NextResponse.json({error:"Unauthorized"},{status:401});
 const {error,count}=await getSupabase().from("temporary_inboxes").delete({count:"exact"}).neq("status","__never_match__");
 if(error) return NextResponse.json({error:"Gagal menghapus semua inbox"},{status:500});
 return NextResponse.json({deleted:count??0});
}
