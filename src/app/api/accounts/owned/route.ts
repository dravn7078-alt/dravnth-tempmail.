import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { ownerHash } from "@/lib/owner";
export const runtime="nodejs";
export async function DELETE(req:Request) {
 const owner=ownerHash(req); if(!owner) return NextResponse.json({error:"Identitas browser tidak valid"},{status:400});
 const {data,error}=await getSupabase().from("temporary_inboxes").delete().eq("owner_hash",owner).select("id");
 if(error) return NextResponse.json({error:"Gagal menghapus alamat"},{status:500});
 return NextResponse.json({deleted:data?.length||0});
}
