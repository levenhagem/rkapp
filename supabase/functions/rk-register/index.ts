import { createClient } from "npm:@supabase/supabase-js@2.57.4"
const headers = {
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Cache-Control":"no-store"
}
Deno.serve(async req=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers})
  const respond=(ok=false)=>Response.json({ok},{headers})
  if(req.method!=="POST")return respond()
  try{
    const {token,login,password,name}=await req.json()
    if(typeof token!=="string"||!/^[0-9a-f-]{36}$/.test(token)||typeof login!=="string"||!/^[a-z0-9_]{4,30}$/.test(login)||typeof password!=="string"||password.length<10||new TextEncoder().encode(password).length>72||typeof name!=="string"||!name.trim())return respond()
    const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}})
    const enroll=(person:string|null)=>admin.rpc("rk_enroll",{token,person,nickname:name.trim()})
    if(!(await enroll(null)).data)return respond()
    const {data,error}=await admin.auth.admin.createUser({email:login+"@rk.invalid",password,email_confirm:true})
    if(error||!data.user)return respond()
    const joined=await enroll(data.user.id)
    if(joined.data===false)await admin.auth.admin.deleteUser(data.user.id)
    return respond(joined.data===true)
  }catch{return respond()}
})
