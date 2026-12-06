// Local API test: node --experimental-sqlite tools/api-test.mjs  (Node 22+, D1 emulated with node:sqlite)
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
const sqlite = new DatabaseSync(":memory:");
sqlite.exec("PRAGMA foreign_keys=ON");
for (const m of ["0001_init.sql","0002_admin.sql","0003_settings.sql"]) sqlite.exec(fs.readFileSync(new URL("../d1/migrations/"+m, import.meta.url),"utf8"));
const wrap=(sql,args=[])=>({
  bind:(...a)=>wrap(sql,a),
  first:async()=>sqlite.prepare(sql).get(...args)||null,
  all:async()=>({results:sqlite.prepare(sql).all(...args)}),
  run:async()=>{const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}},
  _run:()=>{const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}},
});
const files=new Map();
const env={SESSION_SECRET:"x".repeat(40),ADMIN_PHONES:"+20 107 000 0009, 01000000008",
 DB:{prepare:(s)=>wrap(s),batch:async(st)=>{sqlite.exec("BEGIN");try{const o=st.map(s=>s._run());sqlite.exec("COMMIT");return o}catch(e){sqlite.exec("ROLLBACK");throw e}}},
 FILES:{put:async(k,b,o)=>{if(env.failKV)throw new Error("kv down");files.set(k,{b,o})},getWithMetadata:async(k)=>files.has(k)?{value:files.get(k).b,metadata:files.get(k).o.metadata}:{value:null,metadata:null}}}; // KV emulation
const {onRequest}=await import("../functions/api/[[route]].js");
class Jar{c="";}
async function req(jar,method,path,body,extra={}){
  const headers={origin:"https://x.test",["x-abl"]:"1","cf-connecting-ip":extra.ip||"1.1.1.1",...(jar.c?{cookie:jar.c}:{}),...(extra.headers||{})};
  let b; if(body!==undefined&&!extra.raw){headers["content-type"]="application/json";b=JSON.stringify(body)} if(extra.raw){b=extra.raw}
  const r=new Request("https://x.test/api/"+path,{method,headers,body:b});
  const res=await onRequest({request:r,env,params:{route:path.split("?")[0].split("/")}});
  const sc=res.headers.get("set-cookie"); if(sc) jar.c=sc.split(";")[0].endsWith("=")?"":sc.split(";")[0];
  const ct=res.headers.get("content-type")||"";
  return {s:res.status,j:ct.includes("json")?await res.json():null,sc};
}
let pass=0,bad=0;const ok=(n,c,x)=>{if(c)pass++;else{bad++;console.log("FAIL",n,JSON.stringify(x))}};
const T=new Jar(),S=new Jar(),S2=new Jar();
let r=await req(T,"POST","auth/register",{phone:"01000000001",password:"password1",fullName:"Teacher Amr"});
ok("reg",r.s===200&&r.sc.includes("HttpOnly")&&r.sc.includes("Secure")&&r.sc.includes("SameSite=Lax"),r);
ok("no hash leak",!JSON.stringify(r.j).includes("pw_hash"));
sqlite.exec("UPDATE profiles SET role='teacher' WHERE phone='01000000001'");
r=await req(S,"POST","auth/register",{phone:"01000000002",password:"password1",fullName:"Student One",role:"teacher"});
ok("student role",r.j.profile.role==="student",r);
r=await req(S2,"POST","auth/register",{phone:"01000000003",password:"password1",fullName:"Student Two"});
r=await req(new Jar(),"POST","auth/register",{phone:"01000000002",password:"password1",fullName:"Dup"});ok("dup",r.s===409,r);
// csrf
r=await req(S,"POST","auth/logout",{},{headers:{origin:"https://evil.test"}});ok("csrf",r.s===403,r);
r=await req(S,"POST","auth/logout",{},{headers:{"x-abl":"0"}});ok("csrf hdr",r.s===403,r);
// login + rate limit
const L=new Jar();
r=await req(L,"POST","auth/login",{phone:"01000000002",password:"password1"});ok("login",r.s===200,r);
r=await req(L,"GET","auth/me");ok("me",r.j.profile&&r.j.profile.phone==="01000000002",r);
for(let i=0;i<8;i++) r=await req(new Jar(),"POST","auth/login",{phone:"01000000003",password:"bad"+i},{ip:"9.9.9."+i});
ok("rate 429",(await req(new Jar(),"POST","auth/login",{phone:"01000000003",password:"password1"},{ip:"8.8.8.8"})).s===429);
r=await req(new Jar(),"POST","auth/login",{phone:"01999999999",password:"x12345678"});ok("unknown 401",r.s===401,r);
// tampered cookie
const bad_=new Jar();bad_.c=S.c.slice(0,-3)+"abc";r=await req(bad_,"GET","auth/me");ok("tamper",r.j.profile===null,r);
// courses
r=await req(S,"POST","t/courses",{rows:{title:"x"}});ok("student can't create course",r.s===403,r);
r=await req(T,"POST","t/courses",{rows:{title:"Math 3",is_published:true,price_egp:100}});ok("course",r.s===200&&r.j.data[0].teacher_id,r);
const cid=r.j.data[0].id;
r=await req(T,"POST","t/lessons",{rows:{course_id:cid,title:"L1",youtube_id:"dQw4w9WgXcQ",position:1}});ok("lesson",r.s===200,r);
r=await req(new Jar(),"GET","t/courses");ok("anon sees published",r.s===200&&r.j.data.length===1,r);
r=await req(new Jar(),"GET","t/profiles");ok("anon profiles 401",r.s===401,r);
r=await req(S,"GET","t/lessons");ok("non-enrolled sees outline but video id masked",r.j.data.length===1&&r.j.data[0].youtube_id===null&&r.j.data[0].title==="L1",r);
r=await req(new Jar(),"GET","t/lessons");ok("anon outline masked",r.j.data.length===1&&r.j.data[0].youtube_id===null,r);
// codes
r=await req(S,"POST","rpc/create_activation_codes",{p_course_id:cid,p_count:2});ok("student cannot create codes",r.s===403,r);
r=await req(T,"POST","rpc/create_activation_codes",{p_course_id:cid,p_count:3});ok("codes",r.s===200&&r.j.data.length===3&&/^[A-Z2-9]{10}$/.test(r.j.data[0].code),r);
const codes=r.j.data.map(x=>x.code);
r=await req(T,"POST","rpc/list_activation_codes",{p_course_id:cid});ok("list no plaintext",r.j.data.length===3&&!JSON.stringify(r.j).includes(codes[0]),r);
r=await req(S,"GET","t/activation_codes");ok("codes table closed",r.s===404,r);
r=await req(S,"POST","rpc/redeem_activation_code",{p_code:"WRONGCODE1"});ok("bad code",r.s===400,r);
r=await req(S,"POST","rpc/redeem_activation_code",{p_code:codes[0].toLowerCase()});ok("redeem",r.s===200,r);
r=await req(S2,"POST","rpc/redeem_activation_code",{p_code:codes[0]});ok("reuse",r.s===400,r);
r=await req(S,"GET","t/lessons");ok("enrolled sees video id",r.j.data.length===1&&r.j.data[0].youtube_id==="dQw4w9WgXcQ",r);
r=await req(S2,"GET","t/enrollments");ok("s2 sees no enrollments",r.j.data.length===0,r);
r=await req(S,"GET","t/profiles");ok("student sees only self",r.j.data.length===1,r);
r=await req(T,"GET","t/profiles");ok("teacher sees self+student",r.j.data.length===2,r);
r=await req(S,"PATCH","t/profiles",{eq:{id:r.j.data[0].id},patch:{role:"teacher"}});ok("role escalation blocked",r.s===403,r);
// redeem brute force
for(let i=0;i<10;i++) await req(S2,"POST","rpc/redeem_activation_code",{p_code:"BADCODE"+i});
r=await req(S2,"POST","rpc/redeem_activation_code",{p_code:codes[1]});ok("redeem rate limit",r.s===429,r);
// progress
const lid=(await req(T,"GET","t/lessons")).j.data[0].id;
r=await req(S,"PUT","t/lesson_progress",{row:{lesson_id:lid,watched_sec:5,completed:false},keys:["student_id","lesson_id"]});ok("progress ins",r.s===200,r);
r=await req(S,"PUT","t/lesson_progress",{row:{lesson_id:lid,watched_sec:50,completed:true},keys:["student_id","lesson_id"]});ok("progress upd",r.s===200&&r.j.data[0].completed===1,r);
r=await req(S2,"PUT","t/lesson_progress",{row:{lesson_id:lid,watched_sec:1},keys:["student_id","lesson_id"]});ok("not enrolled progress",r.s===403,r);
// homework
r=await req(T,"POST","t/homework",{rows:{course_id:cid,title:"HW1",max_score:10}});const hid=r.j.data[0].id;ok("hw",r.s===200,r);
r=await req(S,"POST","t/homework",{rows:{course_id:cid,title:"x"}});ok("student hw create denied",r.s===403,r);
r=await req(S,"POST","files/homework",undefined,{raw:new Uint8Array([1,2,3]),headers:{"content-type":"application/pdf","x-homework-id":hid,"x-filename":"a%20b.pdf","content-length":"3"}});ok("upload",r.s===200&&r.j.key,r);
const key=r.j.key;
r=await req(S,"POST","files/homework",undefined,{raw:new Uint8Array([1]),headers:{"content-type":"application/pdf","x-homework-id":hid,"content-length":String(21*1024*1024)}});ok("over 20MiB",r.s===400&&r.j.error.includes("20"),r);
r=await req(S,"POST","files/homework",undefined,{raw:new Uint8Array([1]),headers:{"content-type":"text/html","x-homework-id":hid,"content-length":"1"}});ok("bad type",r.s===400,r);
env.failKV=true;r=await req(S,"POST","files/homework",undefined,{raw:new Uint8Array([1]),headers:{"content-type":"application/pdf","x-homework-id":hid,"content-length":"1"}});ok("kv write fail clear",r.s===502,r);env.failKV=false;
r=await req(S2,"POST","files/homework",undefined,{raw:new Uint8Array([1]),headers:{"content-type":"application/pdf","x-homework-id":hid,"content-length":"1"}});ok("upload not enrolled",r.s===403,r);
r=await req(S,"PUT","t/homework_submissions",{row:{homework_id:hid,answer_text:"ans",file_url:key,score:10},keys:["homework_id","student_id"]});ok("submit ignores score",r.s===200&&r.j.data[0].score===null,r);
const subid=r.j.data[0].id;
r=await req(S,"PATCH","t/homework_submissions",{eq:{id:subid},patch:{score:10}});ok("self-grade blocked",r.s===403,r);
r=await req(T,"PATCH","t/homework_submissions",{eq:{id:subid},patch:{score:8,feedback:"good"}});ok("grade",r.s===200&&r.j.data[0].score===8&&r.j.data[0].graded_at,r);
let d=await onRequest({request:new Request("https://x.test/api/files?key="+encodeURIComponent(key),{headers:{cookie:T.c}}),env,params:{route:["files"]}});ok("teacher download",d.status===200&&d.headers.get("content-type")==="application/pdf"&&(await d.arrayBuffer()).byteLength===3&&d.headers.get("x-content-type-options")==="nosniff",d.status);
d=await onRequest({request:new Request("https://x.test/api/files?key="+encodeURIComponent(key),{headers:{cookie:S2.c}}),env,params:{route:["files"]}});ok("other download denied",d.status===403,d.status);
// exams
r=await req(T,"POST","t/exams",{rows:{course_id:cid,title:"E1",duration_min:30,max_score:100}});const eid=r.j.data[0].id;
r=await req(T,"POST","t/exam_questions",{rows:[{exam_id:eid,position:1,prompt:"1+1",choices:["1","2","3"]},{exam_id:eid,position:2,prompt:"2+2",choices:["3","4"]}]});ok("questions",r.s===200&&r.j.data[0].choices[1]==="2",r);
const qs=r.j.data;
r=await req(T,"POST","t/exam_answer_keys",{rows:[{question_id:qs[0].id,correct_index:1},{question_id:qs[1].id,correct_index:1}]});ok("keys",r.s===200,r);
r=await req(S,"GET","t/exam_answer_keys");ok("student keys denied",r.j.data.length===0,r);
r=await req(S,"GET","t/exam_questions");ok("no questions before start",r.j.data.length===0,r);
r=await req(S,"POST","rpc/start_exam",{p_exam_id:eid});ok("start",r.s===200,r);
r=await req(S,"GET","t/exam_questions");ok("questions after start, no key",r.j.data.length===2&&!("correct_index" in r.j.data[0]),r);
r=await req(S,"POST","rpc/submit_exam",{p_exam_id:eid,p_answers:{[qs[0].id]:1,[qs[1].id]:0}});ok("grade 50",r.s===200&&r.j.data.score===50,r);
r=await req(S,"POST","rpc/submit_exam",{p_exam_id:eid,p_answers:{}});ok("resubmit blocked",r.s===400,r);
r=await req(S,"POST","t/exam_results",{rows:{exam_id:eid,student_id:"x",score:100}});ok("student result forge",r.s===403,r);
// timer
r=await req(T,"POST","t/exams",{rows:{course_id:cid,title:"E2",duration_min:1}});const e2=r.j.data[0].id;
await req(S,"POST","rpc/start_exam",{p_exam_id:e2});sqlite.exec("UPDATE exam_attempts SET started_at='2020-01-01T00:00:00.000Z' WHERE exam_id='"+e2+"'");
r=await req(S,"POST","rpc/submit_exam",{p_exam_id:e2,p_answers:{}});ok("timer",r.s===400,r);
// dashboards
r=await req(S,"POST","rpc/student_dashboard",{});ok("student dash",r.s===200&&r.j.data.courses&&r.j.data.results.length===1,r);
r=await req(S,"POST","rpc/teacher_dashboard",{});ok("student teacher dash denied",r.s===403,r);
r=await req(T,"POST","rpc/teacher_dashboard",{});ok("teacher dash",r.s===200&&r.j.data.codes.length===3&&r.j.data.submissions.length===1,r);
// announcements / attendance
r=await req(T,"POST","t/announcements",{rows:{course_id:cid,title:"hi",body:"b"}});ok("ann",r.s===200,r);
r=await req(S2,"GET","t/announcements");ok("s2 no ann",r.j.data.length===0,r);
r=await req(S,"GET","t/announcements");ok("s ann",r.j.data.length===1,r);
const sid=(await req(S,"GET","auth/me")).j.profile.id;
r=await req(T,"PUT","t/attendance",{row:{course_id:cid,student_id:sid,session_date:"2026-12-01",status:"present"},keys:["course_id","student_id","session_date"]});ok("att",r.s===200,r);
r=await req(T,"PUT","t/attendance",{row:{course_id:cid,student_id:sid,session_date:"2026-12-01",status:"absent"},keys:["course_id","student_id","session_date"]});ok("att upd",r.s===200&&r.j.data[0].status==="absent",r);
r=await req(S,"POST","t/attendance",{rows:{course_id:cid,student_id:sid,session_date:"2026-12-02"}});ok("student att denied",r.s===403,r);
// teacher reset pw
r=await req(T,"POST","auth/reset-password",{phone:"01000000003",password:"newpass123"});ok("reset non-enrolled",r.s===404,r);
r=await req(T,"POST","auth/reset-password",{phone:"01000000002",password:"newpass123"});ok("reset",r.s===200,r);
r=await req(S,"GET","auth/me");ok("session killed",r.j.profile===null,r);
r=await req(new Jar(),"POST","auth/login",{phone:"01000000002",password:"newpass123"});ok("login new",r.s===200,r);
// teacher scope: second teacher
sqlite.exec("UPDATE profiles SET role='teacher' WHERE phone='01000000003'");
r=await req(S2,"GET","t/profiles");ok("t2 sees only self",r.j.data.length===1,r);
r=await req(S2,"PATCH","t/courses",{eq:{id:cid},patch:{title:"hacked"}});ok("t2 cannot edit t1 course",r.s===200&&r.j.data.length===0,r);
r=await req(S2,"POST","t/lessons",{rows:{course_id:cid,title:"z"}});ok("t2 cannot add lesson",r.s===403,r);
r=await req(S2,"POST","rpc/teacher_dashboard",{});ok("t2 dash empty",r.j.data.courses.length===0&&r.j.data.codes.length===0,r);
r=await req(S2,"GET","t/credentials");ok("credentials closed",r.s===404);
r=await req(S2,"GET","t/profiles?eq="+encodeURIComponent('{"pw_hash":"x"}'));ok("bad filter col",r.s===400,r);
// ---- admin ----
const AD=new Jar(),AD2=new Jar();
r=await req(AD,"POST","auth/register",{phone:"01070000009",password:"password1",fullName:"Admin One"});ok("admin reg flagged",r.j.profile.is_admin===true&&r.j.profile.role==="student",r);
r=await req(AD2,"POST","auth/register",{phone:"01000000008",password:"password1",fullName:"Admin Two"});ok("admin2 flagged (normalized)",r.j.profile.is_admin===true,r);
r=await req(S,"POST","auth/login",{phone:"01000000002",password:"newpass123"});const SS=new Jar();r=await req(SS,"POST","auth/login",{phone:"01000000002",password:"newpass123"});
ok("student not admin",r.j.profile.is_admin===false,r);
r=await req(SS,"GET","admin/users");ok("student 403 users",r.s===403,r);
r=await req(SS,"POST","admin/set-role",{id:sid,role:"teacher"});ok("student cannot self promote",r.s===403,r);
r=await req(T,"GET","admin/users");ok("teacher 403 users",r.s===403,r);
r=await req(new Jar(),"GET","admin/users");ok("anon 401 users",r.s===401,r);
r=await req(AD,"GET","admin/users");ok("admin lists",r.s===200&&r.j.users.length>=5&&!JSON.stringify(r.j).includes("pw_hash"),r);
r=await req(AD,"GET","admin/users?q=0100000000");ok("search phone",r.j.users.length>=3,r);
r=await req(AD,"GET","admin/users?q=Student%20One");ok("search name",r.j.users.length===1&&r.j.users[0].id===sid,r);
r=await req(AD,"GET","admin/users?q=%25");ok("wildcard escaped",r.j.users.length===0,r);
r=await req(AD,"POST","admin/set-role",{id:sid,role:"teacher"});ok("promote",r.s===200&&r.j.user.role==="teacher",r);
r=await req(SS,"POST","rpc/teacher_dashboard",{});ok("promoted works as teacher",r.s===200,r);
r=await req(AD,"POST","admin/set-role",{id:sid,role:"student"});ok("demote",r.s===200,r);
r=await req(SS,"POST","rpc/teacher_dashboard",{});ok("demoted loses teacher",r.s===403,r);
r=await req(AD,"POST","admin/set-role",{id:sid,role:"admin"});ok("cannot set admin role",r.s===400,r);
const adminId=(await req(AD,"GET","auth/me")).j.profile.id;
r=await req(AD,"POST","admin/set-role",{id:adminId,role:"teacher"});ok("no self demote",r.s===400,r);
r=await req(AD,"POST","admin/set-active",{id:adminId,active:false});ok("no self deactivate",r.s===400,r);
const ad2Id=(await req(AD2,"GET","auth/me")).j.profile.id;
r=await req(AD,"POST","admin/set-active",{id:ad2Id,active:false});ok("cannot touch other admin",r.s===403,r);
r=await req(AD,"POST","admin/set-active",{id:sid,active:false});ok("deactivate",r.s===200,r);
r=await req(SS,"GET","auth/me");ok("deactivated session dead",r.j.profile===null,r);
r=await req(new Jar(),"POST","auth/login",{phone:"01000000002",password:"newpass123"});ok("deactivated login blocked",r.s===403,r);
r=await req(AD,"POST","admin/set-active",{id:sid,active:true});ok("reactivate",r.s===200,r);
r=await req(new Jar(),"POST","auth/login",{phone:"01000000002",password:"newpass123"});ok("reactivated login",r.s===200,r);
r=await req(AD,"POST","admin/set-role",{id:"nope",role:"teacher"});ok("unknown user 404",r.s===404,r);
r=await req(AD,"POST","admin/set-active",{id:sid,active:"no"});ok("bad active 400",r.s===400,r);
r=await req(AD,"POST","admin/set-role",{id:sid,role:"teacher"},{headers:{origin:"https://evil.test"}});ok("admin csrf",r.s===403,r);
r=await req(AD,"POST","t/profiles",{rows:{role:"teacher"}});ok("no profile insert via table api",r.s===403,r);
r=await req(AD,"PATCH","t/profiles",{eq:{id:sid},patch:{role:"teacher"}});ok("admin cannot role-patch via table",r.s===403,r);
// seeded teacher path still works
r=await req(T,"POST","rpc/teacher_dashboard",{});ok("seeded teacher still ok",r.s===200,r);
// settings
r=await req(new Jar(),"GET","settings");ok("settings public read empty",r.s===200&&JSON.stringify(r.j.settings)==="{}"&&r.j.settings,r);
const NS=new Jar();await req(NS,"POST","auth/register",{phone:"01000000077",password:"password1",fullName:"Settings Student"});
r=await req(NS,"POST","admin/settings",{values:{vodafone:"01012345678"}});ok("settings non-admin 403",r.s===403,r);
r=await req(new Jar(),"POST","admin/settings",{values:{vodafone:"01012345678"}});ok("settings anon 401",r.s===401,r);
r=await req(AD,"POST","admin/settings",{values:{vodafone:"٠١٠١٢٣٤٥٦٧٨",instapay:"Amr@InstaPay",whatsapp:"01012345678",email:"A@B.com",facebook:"facebook.com/amr",tiktok:"https://www.tiktok.com/@amr",note:"  واتساب فقط  "}});
ok("settings write+normalize",r.s===200&&r.j.settings.vodafone==="01012345678"&&r.j.settings.instapay==="amr@instapay"&&r.j.settings.whatsapp==="+201012345678"&&r.j.settings.email==="a@b.com"&&r.j.settings.facebook==="https://facebook.com/amr"&&r.j.settings.note==="واتساب فقط",r);
r=await req(new Jar(),"GET","settings");ok("settings public read",r.s===200&&r.j.settings.vodafone==="01012345678"&&Object.keys(r.j.settings).length===7&&r.sc===null,r);
for(const [k,v] of [["vodafone","123"],["facebook","https://evil.com/x"],["instagram","javascript:alert(1)"],["email","not-mail"],["instapay","a b"],["whatsapp","12"],["bogus","x"],["note","x".repeat(201)]]){
  r=await req(AD,"POST","admin/settings",{values:{[k]:v}});ok("settings reject "+k,r.s===400,r);}
r=await req(AD,"POST","admin/settings",{values:{vodafone:"",facebook:""}});ok("settings clear",r.s===200&&!("vodafone" in r.j.settings)&&!("facebook" in r.j.settings)&&r.j.settings.instapay,r);
r=await req(AD,"POST","admin/settings",{values:{vodafone:"01012345678"}},{headers:{origin:"https://evil.test"}});ok("settings csrf",r.s===403,r);
r=await req(new Jar(),"GET","settings");ok("settings cleared hidden",!("vodafone" in r.j.settings)&&!("facebook" in r.j.settings),r);
for(let i=0;i<60;i++) await req(AD,"POST","admin/set-role",{id:sid,role:"student"});
r=await req(AD,"POST","admin/set-role",{id:sid,role:"student"});ok("admin rate limit",r.s===429,r);
console.log("pass",pass,"fail",bad);
