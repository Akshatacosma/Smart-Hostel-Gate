const STORE = "smart-hostel-gate-v16";

const EMPTY_STUDENT = () => ({
  roll:"", name:"", department:"", year:"", semester:"", phone:"", room:"", block:"", photo:"", guardians:[]
});

const DEFAULT_STATE = {
  students:{},
  passes:[],
  attendance:{},
  events:[],
  staff:{
    warden:{name:"",phone:"",block:"",id:""},
    hostelSecurity:{name:"",phone:"",id:"",shift:""},
    collegeSecurity:{name:"",phone:"",id:"",shift:""},
    admin:{name:"",phone:"",id:""}
  },
  dark:false
};

const safeStorage = (()=>{
  try{
    const s = window.localStorage;
    const probe = "__shg_probe__";
    s.setItem(probe,"1"); s.removeItem(probe);
    return s;
  }catch{return {getItem:()=>null,setItem:()=>{},removeItem:()=>{}};}
})();

function normalizeState(raw){
  const s = raw && typeof raw === "object" ? raw : structuredClone(DEFAULT_STATE);
  s.students = s.students && typeof s.students === "object" && !Array.isArray(s.students) ? s.students : {};
  s.passes = Array.isArray(s.passes) ? s.passes : [];
  s.attendance = s.attendance && typeof s.attendance === "object" ? s.attendance : {};
  s.events = Array.isArray(s.events) ? s.events : [];
  s.staff = s.staff && typeof s.staff === "object" ? s.staff : structuredClone(DEFAULT_STATE.staff);
  ["warden","hostelSecurity","collegeSecurity","admin"].forEach(k=>{s.staff[k] = {...DEFAULT_STATE.staff[k], ...(s.staff[k]||{})};});
  Object.values(s.students).forEach(st=>{
    st.guardians = Array.isArray(st.guardians) ? st.guardians : [];
    st.guardians = st.guardians.slice(0,6);
  });
  return s;
}

let state;
try{ state = normalizeState(JSON.parse(safeStorage.getItem(STORE)||"null")); }
catch{ state = normalizeState(null); }
function save(){ try{ safeStorage.setItem(STORE, JSON.stringify(state)); }catch{} }
save();

let role="student";
let view="login";
let currentStudentRoll="";
let studentDraft=EMPTY_STUDENT();
let studentDraftPhoto="";
let currentParent={studentRoll:"",guardianId:""};
let applyGuardianId="";

const roles={student:"Student",parent:"Parent / Guardian",warden:"Warden",hostelSecurity:"Hostel Security",collegeSecurity:"College Security",admin:"Administration"};
const nav={
  student:[["dashboard","Home"],["profile","Profile"],["parents","Parents & Guardians"],["attendance","Attendance"],["outing","Gate Pass"],["passes","My Passes"],["history","History"]],
  parent:[["dashboard","Home"],["profile","Profile"],["apply","Gate Pass"],["passes","My Passes"],["history","History"]],
  warden:[["dashboard","Home"],["approvals","Approvals"],["students","Students"],["attendance","Attendance"],["live","Live Status"],["logs","History / Logs"]],
  hostelSecurity:[["dashboard","Home"],["verify","Verify"],["live","Live Status"],["logs","History / Logs"]],
  collegeSecurity:[["dashboard","Home"],["verify","Verify"],["live","Live Status"],["logs","History / Logs"]],
  admin:[["dashboard","Home"],["profiles","Profiles"],["attendance","Attendance"],["rules","Rules"],["logs","Audit / History"]]
};

const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
function toast(msg){const x=$("#toast");if(!x)return;x.textContent=msg;x.classList.add("toast-show");clearTimeout(window._toast);window._toast=setTimeout(()=>x.classList.remove("toast-show"),2500);}
function photo(file,cb){if(!file)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type))return toast("Use JPG, PNG or WEBP.");if(file.size>10*1024*1024)return toast("Maximum photo size is 10 MB.");const r=new FileReader();r.onload=()=>cb(r.result);r.readAsDataURL(file);}
function dateFmt(v){return v?new Date(v+"T00:00:00").toLocaleDateString(undefined,{day:"2-digit",month:"short",year:"numeric"}):"—";}
function dateTimeFmt(v){return v?new Date(v).toLocaleString(undefined,{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"—";}
function today(){return new Date().toISOString().slice(0,10);}
function nowIso(){return new Date().toISOString();}
function newId(prefix="SG"){return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2,7).toUpperCase()}`;}
function studentKey(roll){return String(roll||"").trim().toUpperCase();}
function studentByRoll(roll){return state.students[studentKey(roll)] || null;}
function currentStudent(){return studentByRoll(currentStudentRoll);}
function currentParentStudent(){return studentByRoll(currentParent.studentRoll);}
function ensureStudent(roll){const k=studentKey(roll);if(!k)return null;if(!state.students[k])state.students[k]=EMPTY_STUDENT();return state.students[k];}
function studentReady(s){return !!(s&&s.roll&&s.name&&s.department&&s.year&&s.semester&&s.phone&&s.room&&s.block&&s.photo);}
function guardiansOf(s){return s&&Array.isArray(s.guardians)?s.guardians:[];}
function roomKey(v){return String(v||"").trim().toLowerCase();}
function roommatesOf(s){
  if(!s || !s.room || !s.block)return [];
  const rk=roomKey(s.room), bk=roomKey(s.block);
  return Object.values(state.students).filter(x=>x.roll!==s.roll && roomKey(x.room)===rk && roomKey(x.block)===bk && x.name);
}
function addEvent(pass,event,actor,point,meta={}){
  state.events.unshift({id:newId("EV"),time:nowIso(),passId:pass.id,event,actor,point,studentRoll:pass.studentRoll,kind:pass.kind,...meta});
}
function requiresCampusGate(pass){
  if(!pass)return false;
  const reason=String(pass.reason||'').toLowerCase();
  return pass.kind==='studentOuting' && ['going home','emergency','pharmacy / medical'].includes(reason);
}
function timelineSteps(pass){
  if(pass.kind==='studentOuting' && pass.linkedParentPassId){
    if(pass.gateException) return [['request','Request submitted'],['hostelVerify','Hostel Security'],['warden','Warden approval'],['collegeOut','College Security exit'],['completed','Completed']];
    return [['request','Request submitted'],['collegeIn','College Security entry'],['hostelVerify','Hostel Security'],['warden','Warden approval'],['collegeOut','College Security exit'],['completed','Completed']];
  }
  if(pass.kind==='parentVisit'){
    if(pass.gateException) return [['request','Request submitted'],['hostelVerify','Hostel Security'],['warden','Warden approval'],['collegeOut','College Security exit'],['completed','Completed']];
    return [['request','Request submitted'],['collegeIn','College Security entry'],['warden','Warden approval'],['collegeOut','College Security exit'],['completed','Completed']];
  }
  if(pass.kind==='parentPickup'){
    if(pass.gateException) return [['request','Request submitted'],['hostelVerify','Hostel Security'],['warden','Warden approval'],['collegeOut','College Security exit'],['completed','Completed']];
    return [['request','Request submitted'],['collegeIn','College Security entry'],['hostelVerify','Hostel Security'],['warden','Warden approval'],['collegeOut','College Security exit'],['completed','Completed']];
  }
  if(requiresCampusGate(pass)) return [['request','Request submitted'],['warden','Warden approval'],['hostelVerify','Hostel Security'],['collegeOut','College OUT'],['collegeIn','College IN'],['hostelReturn','Hostel return'],['completed','Completed']];
  return [['request','Request submitted'],['warden','Warden approval'],['hostelVerify','Hostel Security'],['hostelReturn','Hostel return'],['completed','Completed']];
}
function stageIndex(pass){return timelineSteps(pass).findIndex(x=>x[0]===pass.stage);}
function timelineHtml(pass){
  const steps=timelineSteps(pass), idx=stageIndex(pass), rejected=pass.stage==="rejected";
  return `<div class="timeline">${steps.map(([key,label],i)=>{const done=!rejected && i<=idx;const active=!rejected&&i===idx;return `<div class="timeline-step ${done?'done':''} ${active?'active':''}"><span class="timeline-dot">${done?'✓':i+1}</span><span>${esc(label)}</span></div>`}).join("")}${rejected?`<div class="timeline-step bad done"><span class="timeline-dot">!</span><span>Rejected</span></div>`:""}</div>`;
}
function statusBadge(pass){
  const m={pending:"Pending",approved:"Approved",hostelVerify:"Hostel checkpoint",collegeIn:"College entry",collegeOut:"College exit",hostelReturn:"Hostel return",completed:"Completed",rejected:"Rejected",cancelled:"Cancelled"};
  const stage=pass.stage||"request";
  const label=pass.stage==="request"?"Pending":m[stage]||stage;
  const cls=(stage==="rejected"||stage==="cancelled")?"bad":(stage==="completed"?"ok":(stage==="request"||stage==="warden")?"pending":"info");
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}
function activePassesForStudent(roll=currentStudentRoll){return state.passes.filter(p=>p.studentRoll===studentKey(roll)&&!["completed","rejected","cancelled"].includes(p.stage));}
function historyPassesForStudent(roll=currentStudentRoll){return state.passes.filter(p=>p.studentRoll===studentKey(roll)&&["completed","rejected","cancelled"].includes(p.stage)).sort((a,b)=>String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt)));}
function activePassesForParent(){return state.passes.filter(p=>p.studentRoll===studentKey(currentParent.studentRoll)&&p.guardianId===currentParent.guardianId&&! ["completed","rejected","cancelled"].includes(p.stage));}
function historyPassesForParent(){return state.passes.filter(p=>p.studentRoll===studentKey(currentParent.studentRoll)&&p.guardianId===currentParent.guardianId&&["completed","rejected","cancelled"].includes(p.stage)).sort((a,b)=>String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt)));}
function pendingPasses(){return state.passes.filter(p=>p.stage==="request");}
function approvedPassCount(){return state.passes.filter(p=>["warden","hostelVerify","collegeOut","collegeIn","hostelReturn"].includes(p.stage)).length;}
function isWeekdayLate(date,time){if(!date||!time)return false;const d=new Date(`${date}T${time}:00`);const day=d.getDay();const mins=d.getHours()*60+d.getMinutes();return day>=1&&day<=5&&mins>=17*60+40;}
function formatRoleUser(){
  if(role==="student")return currentStudent()?.name||"Student";
  if(role==="parent")return currentParentStudent()?.guardians?.find(g=>g.id===currentParent.guardianId)?.name||"Parent / Guardian";
  return state.staff?.[role]?.name||roles[role];
}

function login(){
  document.body.className="";
  view="login";
  $("#app").innerHTML=`<div class="auth">
    <section class="auth-left"><div class="brand"><div class="mark">SG</div><div><b>Smart Hostel Gate</b><span>Paperless movement & visitor verification</span></div></div>
      <div class="auth-copy"><div class="eyebrow">Secure campus workflow</div><h1>Identity first.<br>Gate second.</h1><p>Every student, room, guardian and gate pass is isolated by its own institutional identity.</p></div>
      <div class="auth-foot"><div class="auth-stat"><b>6</b><span>guardian profiles / student</span></div><div class="auth-stat"><b>2</b><span>security checkpoints</span></div><div class="auth-stat"><b>1</b><span>student-specific record set</span></div></div>
    </section>
    <section class="auth-right"><div class="auth-inner"><div class="roles">${Object.entries(roles).map(([k,v])=>`<button class="${role===k?'active':''}" data-role="${k}">${v}</button>`).join("")}</div><div class="auth-heading"><div class="eyebrow">${roles[role]} workspace</div><h2>${roleTitle(role)}</h2><p>${roleSubtitle(role)}</p></div><div id="loginForm"></div></div></section>
  </div>`;
  document.querySelectorAll("[data-role]").forEach(b=>b.onclick=()=>{role=b.dataset.role;login();});
  renderLoginForm();
}
function roleTitle(r){return r==="student"?"Sign in / create your own student profile":`${roles[r]} sign in`;}
function roleSubtitle(r){return({
  student:"Use a unique roll number. Existing data is loaded only for that roll number; a new roll number starts a new student profile.",
  parent:"Enter the linked student's exact roll number. Only that student's registered guardian profiles are loaded.",
  warden:"Review only requests waiting for your decision.",
  hostelSecurity:"See only passes that are ready for the hostel checkpoint.",
  collegeSecurity:"See only passes that are ready for the college gate checkpoint.",
  admin:"Review institutional records and history."
})[r];}
function renderLoginForm(){const box=$("#loginForm");if(role==="student")box.innerHTML=studentLogin();else if(role==="parent")box.innerHTML=parentLogin();else box.innerHTML=staffLogin(role);bindLogin();}

function studentLogin(){
  const draft=currentStudent() || studentDraft;
  if(draft.photo) studentDraftPhoto=draft.photo;
  return `<div class="form-card"><div class="student-auth"><div class="photo-column"><div class="avatar">${draft.photo?`<img src="${esc(draft.photo)}" alt="Student photo">`:"+"}</div><div><b>Student photo <span class="req">*</span></b><small>Real photo · JPG / PNG / WEBP · max 10 MB</small><input id="sf" type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="btn secondary" id="pickS" style="margin-top:8px">${draft.photo?"Change photo":"Upload photo"}</button></div></div>
  <div><div class="grid two"><div class="field"><label>Roll number <span class="req">*</span></label><div style="display:flex;gap:8px"><input id="roll" value="${esc(draft.roll)}" placeholder="324UAM002"><button type="button" class="btn secondary small-btn" id="loadStudent">Load</button></div></div><div class="field"><label>Student phone <span class="req">*</span></label><input id="phone" value="${esc(draft.phone)}" placeholder="Registered phone"></div><div class="field"><label>Full name <span class="req">*</span></label><input id="name" value="${esc(draft.name)}" placeholder="Full name"></div><div class="field"><label>Department <span class="req">*</span></label><input id="dept" value="${esc(draft.department)}" placeholder="B.E. CSE (AI & ML)"></div><div class="field"><label>Year <span class="req">*</span></label><input id="year" value="${esc(draft.year)}" placeholder="3rd Year"></div><div class="field"><label>Semester <span class="req">*</span></label><input id="sem" value="${esc(draft.semester)}" placeholder="5th Semester"></div><div class="field"><label>Room <span class="req">*</span></label><input id="room" value="${esc(draft.room)}" placeholder="10"></div><div class="field"><label>Block <span class="req">*</span></label><input id="block" value="${esc(draft.block)}" placeholder="A Block"></div></div></div></div><div class="helper" style="margin-top:14px"><b>Student isolation:</b> entering a different roll number loads only that student's data. Parents, guardians, gate passes and roommates are never copied from another student.</div><div class="actions"><button class="btn primary" id="studentContinue">Save & continue</button></div></div>`;
}

function parentLogin(){
  const roll=$("#proll")?.value?.trim()||currentParent.studentRoll||"";
  const s=studentByRoll(roll);
  const gs=s?guardiansOf(s):[];
  let linkedHtml=`<div class="notice" style="margin-top:14px"><b>No linked student loaded.</b><br>Enter an exact registered student roll number.</div>`;
  if(s){
    const selected=gs.find(g=>g.id===currentParent.guardianId)||gs[0];
    const options=gs.length?gs.map(g=>`<option value="${esc(g.id)}" ${g.id===selected?.id?'selected':''}>${esc(g.name)} · ${esc(g.relationship)}</option>`).join(""):`<option value="">No guardian profiles registered</option>`;
    const preview=selected?.photo?`<img id="parentPreviewImg" src="${esc(selected.photo)}">`:`<div class="avatar">+</div>`;
    linkedHtml=`<div class="match-card" style="margin-top:14px"><h4>Linked student</h4><div class="linked-identity"><div><b>${esc(s.name)}</b><span>${esc(s.roll)} · ${esc(s.year)} · ${esc(s.semester)}</span></div><div><b>${esc(s.department)}</b><span>Room ${esc(s.room)} · ${esc(s.block)}</span></div></div><div class="field"><label>Choose your registered guardian</label><select id="parentGuardian">${options}</select></div>${gs.length?`<div class="guardian-preview-card" style="margin-top:12px">${preview}<div><b id="parentPreviewName">${esc(selected?.name||"")}</b><span id="parentPreviewRel">${esc(selected?.relationship||"")}</span><small>Registered profile photo used for gate verification.</small></div></div>`:""}<div class="matched">✓ Roll number matched — only this student's guardian records are available.</div></div>`;
  }
  return `<div class="form-card"><div class="field"><label>Student roll number <span class="req">*</span></label><input id="proll" value="${esc(roll)}" placeholder="324UAM002"><small>Student details and only that student's guardian list will load after matching the roll number.</small></div>${linkedHtml}<div class="actions"><button class="btn primary" id="parentContinue">Continue to workspace</button></div></div>`;
}

function staffLogin(k){const x=state.staff[k]||{};return `<div class="form-card"><div class="grid two"><div class="field"><label>Name *</label><input id="stName" value="${esc(x.name)}"></div><div class="field"><label>Phone *</label><input id="stPhone" value="${esc(x.phone)}"></div><div class="field"><label>Staff ID *</label><input id="stId" value="${esc(x.id)}"></div>${k==="warden"?`<div class="field"><label>Assigned block *</label><input id="stBlock" value="${esc(x.block)}"></div>`:k.includes("Security")?`<div class="field"><label>Shift</label><select id="stShift"><option ${x.shift==="Morning"?'selected':''}>Morning</option><option ${x.shift==="Evening"?'selected':''}>Evening</option><option ${x.shift==="Night"?'selected':''}>Night</option></select></div>`:""}</div><div class="actions"><button class="btn primary" id="staffContinue">Save & continue</button></div></div>`;}

function bindLogin(){
  $("#pickS")?.addEventListener("click",()=>$("#sf").click());
  $("#sf")?.addEventListener("change",e=>photo(e.target.files[0],v=>{const roll=studentKey($("#roll").value.trim());if(!roll)return toast("Enter roll number before uploading the photo");studentDraftPhoto=v;const av=$(".photo-column .avatar");if(av)av.innerHTML=`<img src="${esc(v)}" alt="Student photo">`;$("#pickS").textContent="Change photo";}));
  $("#roll")?.addEventListener("input",e=>{const key=studentKey(e.target.value);const existing=studentByRoll(key);if(!existing)return;[ ["phone",existing.phone],["name",existing.name],["dept",existing.department],["year",existing.year],["sem",existing.semester],["room",existing.room],["block",existing.block] ].forEach(([id,v])=>{const el=$("#"+id);if(el)el.value=v||"";});studentDraftPhoto=existing.photo||"";const av=$(".photo-column .avatar");if(av&&existing.photo)av.innerHTML=`<img src="${esc(existing.photo)}" alt="Student photo">`;const btn=$("#pickS");if(btn)btn.textContent=existing.photo?"Change photo":"Upload photo";});
  $("#loadStudent")?.addEventListener("click",()=>{
    const key=studentKey($("#roll").value.trim());
    if(!key)return toast("Enter a roll number first");
    const existing=studentByRoll(key);
    currentStudentRoll=key;
    if(existing){
      studentDraft={...existing,guardians:Array.isArray(existing.guardians)?existing.guardians:[]};
      studentDraftPhoto=existing.photo||"";
      renderLoginForm();
      toast("Existing student profile loaded");
    }else{
      studentDraft=EMPTY_STUDENT(); studentDraft.roll=key; studentDraftPhoto="";
      toast("New student roll detected — enter this student's own details");
    }
  });
  $("#studentContinue")?.addEventListener("click",()=>{
    const form={roll:$("#roll").value.trim(),phone:$("#phone").value.trim(),name:$("#name").value.trim(),department:$("#dept").value.trim(),year:$("#year").value.trim(),semester:$("#sem").value.trim(),room:$("#room").value.trim(),block:$("#block").value.trim()};
    const key=studentKey(form.roll);if(!key)return toast("Roll number is required");
    const existing=state.students[key]||EMPTY_STUDENT();
    Object.assign(existing,form,{roll:key,photo:studentDraftPhoto||existing.photo||""});
    state.students[key]=existing;
    currentStudentRoll=key;
    if(!studentReady(existing))return toast("Complete all student details and upload a real photo");
    save(); loggedIn();
  });
  $("#proll")?.addEventListener("change",()=>{currentParent.studentRoll=studentKey($("#proll").value.trim());renderLoginForm();});
  $("#parentGuardian")?.addEventListener("change",e=>{currentParent.guardianId=e.target.value;renderLoginForm();});
  $("#parentContinue")?.addEventListener("click",()=>{const s=studentByRoll($("#proll").value.trim());if(!s)return toast("No matching student profile found");const gs=guardiansOf(s);const g=gs.find(x=>x.id===$("#parentGuardian")?.value)||gs[0];if(!g)return toast("No registered guardian profile found for this student");currentParent={studentRoll:s.roll,guardianId:g.id};save();loggedIn();});
  $("#staffContinue")?.addEventListener("click",()=>{const x=state.staff[role]||{};x.name=$("#stName").value.trim();x.phone=$("#stPhone").value.trim();x.id=$("#stId").value.trim();if(role==="warden")x.block=$("#stBlock").value.trim();if(role.includes("Security"))x.shift=$("#stShift").value;if(!x.name||!x.phone||!x.id)return toast("Complete staff identity");if(role==="warden"&&!x.block)return toast("Add assigned block");state.staff[role]=x;save();loggedIn();});
}

function loggedIn(){view="dashboard";renderApp();}
function layout(){
  const links=nav[role]||[];
  $("#app").innerHTML=`<div class="app-shell"><header class="topbar"><div class="brand brand-dark"><div class="mark">SG</div><div><b>Smart Hostel Gate</b><span>${roles[role]} · ${esc(formatRoleUser())}</span></div></div><nav class="topnav">${links.map(([id,label])=>`<button class="${view===id||view==="dashboard"&&id==="dashboard"?'active':''}" data-view="${id}">${label}</button>`).join("")}</nav><div class="top-actions"><div class="bubble">${role==="student"&&currentStudent()?.photo?`<img src="${esc(currentStudent().photo)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover">`:role==="parent"&&currentParentStudent()?.guardians?.find(g=>g.id===currentParent.guardianId)?.photo?`<img src="${esc(currentParentStudent().guardians.find(g=>g.id===currentParent.guardianId).photo)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover">`:roles[role][0]}</div><button class="btn secondary" id="logout">Logout</button></div></header><main class="main"><div class="page-title"><div><small>${roles[role]} workspace</small><h1>${title()}</h1></div></div><div id="screen"></div></main></div>`;
  document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{view=b.dataset.view;renderApp();});
  $("#logout").onclick=()=>{role="student";view="login";currentStudentRoll="";studentDraft=EMPTY_STUDENT();studentDraftPhoto="";currentParent={studentRoll:"",guardianId:""};login();};
}
function title(){return({dashboard:"Home",profile:"Profile",parents:"Parents & Guardians",attendance:"Attendance",outing:"Student Gate Pass",passes:"My Passes",history:"History",apply:"Gate Pass",approvals:"Approvals",students:"Student Directory",live:"Live Status",logs:"Entry / Exit History",verify:"Gate Verification",profiles:"Profiles",rules:"Rules"})[view]||"Home";}
function renderApp(){if(view==="login"){login();return;}layout();document.body.classList.toggle("dark",state.dark);$("#screen").innerHTML=screen();bindScreen();}
function stats(items){return `<div class="metrics">${items.map(x=>`<div class="card metric"><span>${esc(x[0])}</span><b>${esc(x[1])}</b><small>${esc(x[2])}</small></div>`).join("")}</div>`;}

function screen(){const f={dashboard,profile,parents,attendance,outing,passes,history,apply:applyPass,approvals,students,live,logs,verify,profiles,rules};return (f[view]||dashboard)();}

function dashboard(){
  if(role==="student"){
    const s=currentStudent();return `<section class="hero"><div><div class="eyebrow" style="color:#9eadc4">Student</div><h2>${esc(s?.name||"Student")}</h2><p>${esc(s?.roll||"Roll number")} · ${esc(s?.department||"Department")} · ${esc(s?.year||"Year")} · ${esc(s?.semester||"Semester")}</p><div class="hero-actions"><button class="btn primary" data-go="outing">New gate pass</button><button class="btn secondary" data-go="parents">Parents & guardians</button></div></div><div class="hero-photo">${s?.photo?`<img src="${esc(s.photo)}" data-photo="${esc(s.photo)}" data-name="${esc(s.name)}">`:""}</div></section>${stats([["Parents / guardians",`${guardiansOf(s).length}/6`,`For ${s?.roll||"this student"}`],["Attendance",todayAttendanceLabel(s?.roll),"Today's hostel roll call"],["Active passes",activePassesForStudent(s?.roll).length,"Only this student's passes"]])}<section class="section card panel"><div class="section-head"><div><div class="eyebrow">Hostel attendance</div><h3>Today's attendance</h3><p class="sub">Self-mark first; room-matched students can report and the target student confirms or disagrees.</p></div><button class="btn primary" data-go="attendance">Open attendance</button></div>${attendanceMini(s?.roll)}</section>`;
  }
  if(role==="parent"){
    const s=currentParentStudent(),g=s?.guardians?.find(x=>x.id===currentParent.guardianId),active=activePassesForParent(),next=active[0];
    return `<section class="hero"><div><div class="eyebrow" style="color:#9eadc4">Parent / Guardian workspace</div><h2>${esc(g?.name||"Parent / Guardian")}</h2><p>Linked student: ${esc(s?.name||"—")} · ${esc(s?.roll||"—")} · Room ${esc(s?.room||"—")} · ${esc(s?.block||"—")}</p><div class="hero-actions"><button class="btn primary" data-go="apply">New gate pass</button><button class="btn secondary" data-go="profile">My profile</button><button class="btn secondary" data-go="history">History</button></div></div><div class="hero-photo">${g?.photo?`<img src="${esc(g.photo)}" data-photo="${esc(g.photo)}" data-name="${esc(g.name)}">`:""}</div></section>${stats([["Linked student",s?.roll||"—",s?.name||"Not linked"],["Registered guardians",`${guardiansOf(s).length}/6`,"Available to this family"],["Active passes",String(active.length),next?next.title:"No active movement"]])}<div class="grid two"><section class="card panel"><div class="section-head"><div><div class="eyebrow">Student information</div><h3>Linked student profile</h3><p class="sub">Only the student matched to this login is shown.</p></div><button class="btn secondary" data-go="profile">Open profile</button></div>${linkedStudentCard(s,g)}</section><section class="card panel"><div class="section-head"><div><div class="eyebrow">Current movement</div><h3>${next?esc(next.title):"No active request"}</h3><p class="sub">Only this guardian's movement records are shown here.</p></div><button class="btn primary" data-go="passes">Open passes</button></div>${next?timelineHtml(next):empty("No active pass","Create a parent visit or parent pickup request.")}</section></div><section class="section card panel"><div class="section-head"><div><div class="eyebrow">Family records</div><h3>Registered guardians</h3><p class="sub">These profiles belong only to the linked student and can be viewed or edited.</p></div><button class="btn secondary" data-go="profile">View / edit profiles</button></div><div class="parent-grid">${guardianEditorList(s,true)}</div></section>`;
  }
  if(role==="warden")return `${stats([["Pending",pendingPasses().length,"Only requests waiting for Warden"],["Approved / active",approvedPassCount(),"Already authorized"],["Assigned block",state.staff.warden.block||"—","Warden workspace"]])}<section class="section card panel"><h3>Approval queue</h3><p class="sub">Security checkpoints do not appear here; this workspace is only for Warden decisions.</p><button class="btn primary" data-go="approvals">Review requests</button></section>`;
  if(role==="hostelSecurity")return `${stats([["Ready at hostel",hostelReadyPasses().length,"Approved by Warden"],["Outside now",outsidePasses().length,"Active movements"],["Checkpoint","Hostel","Hostel-side verification"]])}<section class="section card panel"><h3>Hostel checkpoint</h3><p class="sub">Only passes already approved by the Warden appear here.</p><button class="btn primary" data-go="verify">Verify ready passes</button></section>`;
  if(role==="collegeSecurity")return `${stats([["Ready at college",collegeReadyPasses().length,"Passed hostel checkpoint / visit entry"],["Outside now",outsidePasses().length,"Active movements"],["Checkpoint","College gate","Final campus gate"]])}<section class="section card panel"><h3>College main gate</h3><p class="sub">Only passes ready for the college gate are exposed to this team.</p><button class="btn primary" data-go="verify">Open gate verification</button></section>`;
  return `${stats([["Students",Object.keys(state.students).length,"Unique roll numbers"],["Passes",state.passes.length,"Student-specific records"],["History events",state.events.length,"Audit trail"]])}<section class="section card panel"><h3>Administration</h3><p class="sub">No sample identities are preloaded. Every student record is keyed by its own roll number.</p></section>`;
}

function linkedStudentCard(s,g){if(!s)return "";return `<section class="section card panel"><div class="linked-student-head">${s.photo?`<img class="student-linked-photo" src="${esc(s.photo)}" data-photo="${esc(s.photo)}" data-name="${esc(s.name)}">`:""}<div><div class="eyebrow">Linked student</div><h3 style="margin:3px 0">${esc(s.name)}</h3><p class="sub" style="margin:0">${esc(s.roll)} · ${esc(s.department)} · ${esc(s.year)} · ${esc(s.semester)}</p></div></div><div class="grid four" style="margin-top:16px"><div><span>Roll number</span><b>${esc(s.roll)}</b></div><div><span>Department</span><b>${esc(s.department)}</b></div><div><span>Year</span><b>${esc(s.year)}</b></div><div><span>Semester</span><b>${esc(s.semester)}</b></div><div><span>Phone</span><b>${esc(s.phone)}</b></div><div><span>Room</span><b>${esc(s.room)} · ${esc(s.block)}</b></div><div><span>Parent profile</span><b>${esc(g?.relationship||"Guardian")}</b></div></div></section>`;}

function profile(){
  if(role==="student"){
    const s=currentStudent();return `<div class="grid two"><section class="card panel"><h3>Student identity</h3><p class="sub">This profile is keyed to the student's own roll number.</p><div class="grid two"><div class="field"><label>Roll number</label><input id="sid" value="${esc(s.roll)}" readonly></div><div class="field"><label>Student phone *</label><input id="sphone" value="${esc(s.phone)}"></div><div class="field"><label>Full name *</label><input id="sname" value="${esc(s.name)}"></div><div class="field"><label>Department *</label><input id="sdept" value="${esc(s.department)}"></div><div class="field"><label>Year *</label><input id="syear" value="${esc(s.year)}"></div><div class="field"><label>Semester *</label><input id="ssem" value="${esc(s.semester)}"></div><div class="field"><label>Room *</label><input id="sroom" value="${esc(s.room)}"></div><div class="field"><label>Block *</label><input id="sblock" value="${esc(s.block)}"></div></div><div class="actions"><button class="btn primary" id="saveProfile">Save</button></div></section><section class="card panel"><h3>Student photo *</h3><p class="sub">Large photo used for identity verification.</p><div style="text-align:center">${s.photo?`<img class="avatar" src="${esc(s.photo)}" data-photo="${esc(s.photo)}" data-name="${esc(s.name)}">`:`<div class="avatar">+</div>`}<input id="profilePhoto" type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="btn secondary" id="changeProfilePhoto">${s.photo?"Change photo":"Upload photo"}</button></div></section></div>${guardianManager(s,false)}${roommateManager(s)}`;
  }
  if(role==="parent")return parentProfile();
  return `<section class="card panel"><h3>${roles[role]} profile</h3><p class="sub">${esc(formatRoleUser())}</p><div class="grid two"><div><span>Phone</span><b>${esc(state.staff[role]?.phone||"—")}</b></div><div><span>Staff ID</span><b>${esc(state.staff[role]?.id||"—")}</b></div></div></section>`;
}
function parentProfile(){const s=currentParentStudent(),g=s?.guardians?.find(x=>x.id===currentParent.guardianId);if(!s||!g)return empty("Parent profile unavailable","Log in with the correct student roll number and a registered guardian.");return `<section class="card panel"><div class="eyebrow">Parent / Guardian</div><h3>My profile</h3><p class="sub">Parents can edit their own linked guardian details and, in this prototype, any registered guardian belonging to the same student.</p>${guardianEditorList(s,true)}</section><section class="section card panel"><h3>Linked student</h3><p class="sub">Read-only institutional identity.</p>${linkedStudentCard(s,g)}</section>`;}

function guardianManager(s,isParent){return `<section class="section card panel"><div class="section-head"><div><h3>Parents & guardians</h3><p class="sub">Up to 6 real profiles. Each profile belongs only to ${esc(s.roll)}.</p></div>${guardiansOf(s).length<6?`<button class="btn primary" id="addGuardianTop">+ Add profile</button>`:""}</div>${guardianEditorList(s,isParent)}</section>`;}
function roommateManager(s){
  const rms=roommatesOf(s);
  const roomLabel=s?.room?`${esc(s.room)} · ${esc(s.block)}`:"Room not assigned";
  return `<section class="section card panel profile-roommates">
    <div class="section-head"><div><div class="eyebrow">Shared room</div><h3>Roommates</h3><p class="sub">Only students with the same room number and block are linked to this profile.</p></div><span class="badge info">${rms.length+1} member${rms.length+1===1?'':'s'}</span></div>
    <div class="room-profile-meta"><span>Room</span><b>${roomLabel}</b></div>
    <div class="roommate-profile-grid">
      <div class="roommate-profile-card me"><div class="room-avatar">${s?.photo?`<img src="${esc(s.photo)}" data-photo="${esc(s.photo)}" data-name="${esc(s.name||'Student')}">`:'+'}</div><div><b>${esc(s?.name||'Student')}</b><span>${esc(s?.roll||'')} · You</span></div><strong class="status-pill">Your profile</strong></div>
      ${rms.map(r=>`<div class="roommate-profile-card"><div class="room-avatar">${r.photo?`<img src="${esc(r.photo)}" data-photo="${esc(r.photo)}" data-name="${esc(r.name)}">`:'+'}</div><div><b>${esc(r.name)}</b><span>${esc(r.roll)} · Roommate</span></div><strong class="status-pill">${esc(r.room)} · ${esc(r.block)}</strong></div>`).join('')}
    </div>
    ${rms.length?`<p class="profile-note">Attendance for these students is shared through the daily room attendance workflow. Roommates can report one another, and the reported student can confirm or disagree.</p>`:`<div class="empty-inline">No other student is currently registered with the same room and block.</div>`}
  </section>`;
}

function guardianEditorList(s,isParent=false){return `<div class="parent-grid">${guardiansOf(s).map((g,i)=>`<div class="parent-card" data-parent-detail="${i}">${g.photo?`<img src="${esc(g.photo)}" data-photo="${esc(g.photo)}" data-name="${esc(g.name)}">`:`<div class="blank">+</div>`}<b>${esc(g.name)}</b><span>${esc(g.relationship)} · ${esc(g.phone||"No mobile")}</span><div class="guardian-card-actions"><button class="btn primary small-btn" data-apply-g="${esc(g.id)}">Apply gate pass</button><button class="btn secondary small-btn" data-edit-g="${i}">Edit</button>${isParent?"":`<button class="btn secondary small-btn" data-change-g="${i}">${g.photo?"Change photo":"Add photo"}</button>`}<button class="btn secondary small-btn" data-rm-g="${i}">Remove</button></div></div>`).join("")||empty("No guardian profiles","Add the real parent / guardian details for this student.")}</div>`;}
function parents(){const s=currentStudent();return `<section class="card panel"><div class="section-head"><div><div class="eyebrow">Student workspace</div><h3>Parents & guardians</h3><p class="sub">Only this student's registered guardians are shown.</p></div>${guardiansOf(s).length<6?`<button class="btn primary" id="addGuardianTop">+ Add profile</button>`:""}</div>${guardianEditorList(s,false)}</section>`;}

function addGuardian(){const s=currentStudent();if(!s)return toast("Student profile not found");if(guardiansOf(s).length>=6)return toast("Maximum 6 guardian profiles");openGuardianEditor(s,null);}
function openGuardianEditor(s,index){
  const existing=index==null?{id:newId("G"),name:"",relationship:"",phone:"",photo:""}:s.guardians[index];
  const m=document.createElement("div");m.className="viewer";m.innerHTML=`<div class="viewer-bg"></div><div class="form-card" style="position:relative;z-index:2;width:min(620px,92vw)"><button class="viewer-close" id="closeG">×</button><div class="eyebrow">${index==null?'Add':'Edit'} guardian</div><h3>${index==null?'Register a guardian':'Update guardian profile'}</h3><div class="grid two"><div class="field"><label>Name *</label><input id="gName" value="${esc(existing.name)}"></div><div class="field"><label>Relationship *</label><input id="gRel" value="${esc(existing.relationship)}" placeholder="Mother / Father / Guardian / Sibling"></div><div class="field full"><label>Mobile *</label><input id="gPhone" value="${esc(existing.phone)}"></div></div><div class="guardian-preview-card" style="margin-top:12px">${existing.photo?`<img id="gImg" src="${esc(existing.photo)}" data-photo="${esc(existing.photo)}" data-name="${esc(existing.name)}">`:`<div class="avatar">+</div>`}<div><b>Guardian photo</b><small>JPG / PNG / WEBP · max 10 MB</small><input id="gFile" type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="btn secondary" id="gPick" style="margin-top:8px">${existing.photo?'Change photo':'Upload photo'}</button></div></div><div class="actions"><button class="btn secondary" id="cancelG">Cancel</button><button class="btn primary" id="saveG">Save profile</button></div></div>`;
  document.body.appendChild(m);
  let localPhoto=existing.photo;
  const close=()=>m.remove();m.querySelector("#closeG").onclick=close;m.querySelector("#cancelG").onclick=close;
  m.querySelector("#gPick").onclick=()=>m.querySelector("#gFile").click();m.querySelector("#gFile").onchange=e=>photo(e.target.files[0],v=>{localPhoto=v;m.querySelector("#gPick").textContent="Change photo";const box=m.querySelector(".guardian-preview-card");box.querySelector("img,.avatar")?.remove();const img=document.createElement("img");img.src=v;img.id="gImg";img.dataset.photo=v;img.dataset.name=m.querySelector("#gName").value||"Guardian";box.prepend(img);enablePhoto(img);});
  m.querySelector("#saveG").onclick=()=>{const g={id:existing.id,name:m.querySelector("#gName").value.trim(),relationship:m.querySelector("#gRel").value.trim(),phone:m.querySelector("#gPhone").value.trim(),photo:localPhoto};if(!g.name||!g.relationship||!g.phone||!g.photo)return toast("Name, relationship, mobile and photo are required");if(index==null)s.guardians.push(g);else s.guardians[index]=g;save();close();toast(index==null?"Guardian added":"Guardian updated");renderApp();};
}

function attendanceKey(date=today()){return date;}
function attendanceRecord(roll,date=today()){const rec=state.attendance[date]?.[studentKey(roll)]||{};return {selfStatus:rec.selfStatus||'Not marked',reports:rec.reports&&typeof rec.reports==='object'?rec.reports:{},selfMarkedAt:rec.selfMarkedAt||null};}
function todayAttendanceLabel(roll=currentStudentRoll){return attendanceRecord(roll).selfStatus||'Not marked';}
function attendanceStatusClass(status){return status==='Present'?'ok':status==='Absent'?'bad':'pending';}
function attendanceDot(status,label=''){return `<span class="att-dot ${status==='Present'?'green':status==='Absent'?'red':'grey'}" title="${esc(label||status)}"></span>`;}
function roomMembers(s){return s?[s,...roommatesOf(s)].sort((a,b)=>a.roll.localeCompare(b.roll)):[];}
function roomDots(s,date=today()){
  return `<div class="attendance-roster">${roomMembers(s).map(m=>{
    const r=attendanceRecord(m.roll,date);
    const label=r.selfStatus==='Not marked'?'Not answered':r.selfStatus;
    const tone=r.selfStatus==='Present'?'present':r.selfStatus==='Absent'?'absent':'pending';
    return `<div class="attendance-roster-item ${tone}">${attendanceDot(r.selfStatus,m.name+': '+label)}<span class="roster-name">${esc(m.name)}</span><span class="roster-status">${esc(label)}</span></div>`;
  }).join('')}</div>`;
}
function reportState(targetRoll,sourceRoll,date=today()){return attendanceRecord(targetRoll,date).reports?.[studentKey(sourceRoll)]||null;}
function attendanceMini(roll=currentStudentRoll){const s=studentByRoll(roll),r=attendanceRecord(roll),peers=roommatesOf(s),confirmed=peers.filter(m=>reportState(roll,m.roll)?.decision==='confirmed').length;return `<div class="attendance-status">${attendanceDot(r.selfStatus,s?.name+': '+r.selfStatus)}<b>${esc(r.selfStatus)}</b><span>${confirmed}/${peers.length} roommate confirmations</span></div>`;}
function attendance(){
  if(role!=="student"&&role!=="warden"&&role!=="admin")return `<section class="card panel">${empty("Attendance unavailable","Attendance is managed by students and reviewed by authorized hostel staff.")}</section>`;
  const date=today();
  if(role==="student"){
    const s=currentStudent(),own=attendanceRecord(s.roll,date),rms=roommatesOf(s),incoming=Object.entries(own.reports).map(([roll,v])=>({roll,...v})),room=roomMembers(s);
    return `<div class="grid two"><section class="card panel"><div class="eyebrow">Daily checkpoint · 5:45 PM</div><h3>Today's hostel attendance</h3><p class="sub">One fresh attendance record is created every day. Your self-mark and every roommate's answer are stored independently.</p><div class="attendance-room-summary"><div><span>Room</span><b>${esc(s.room)} · ${esc(s.block)}</b></div><div><span>Room members</span><b>${room.length}</b></div><div><span>Date</span><b>${esc(dateFmt(date))}</b></div></div><div class="room-dots-label"><b>Room attendance dots</b><span>Green = Present · Red = Absent · Grey = Not answered</span></div>${roomDots(s,date)}<div class="attendance-choice"><select id="attendanceStatus"><option value="Present" ${own.selfStatus==='Present'?'selected':''}>Present</option><option value="Absent" ${own.selfStatus==='Absent'?'selected':''}>Absent</option></select><button class="btn primary" id="markAttendance" ${own.selfStatus!=='Not marked'?'disabled':''}>${own.selfStatus==='Not marked'?'Save attendance':'Recorded today'}</button></div>${attendanceMini(s.roll)}${incoming.length?`<div class="notice" style="margin-top:18px"><b>Roommate answers about you</b>${incoming.map(rep=>{const src=studentByRoll(rep.roll);return `<div class="att-report-row"><div>${attendanceDot(rep.status,src?.name+': '+rep.status)}<div><b>${esc(src?.name||rep.roll)}</b><span>answered <strong>${esc(rep.status)}</strong> for you</span><small>${rep.decision==='pending'?'Waiting for your confirmation':rep.decision==='confirmed'?'You confirmed it':'You disagreed'}</small></div></div><div>${rep.decision==='pending'?`<button class="btn good small-btn" data-att-confirm="${esc(rep.roll)}">Confirm</button><button class="btn secondary small-btn" data-att-disagree="${esc(rep.roll)}">Disagree</button>`:`<span class="badge ${rep.decision==='confirmed'?'ok':'bad'}">${rep.decision==='confirmed'?'Confirmed':'Disagreed'}</span>`}</div></div>`}).join('')}</div>`:`<div class="notice" style="margin-top:18px"><b>No roommate answer yet.</b><br>Each matched roommate can submit Present or Absent for you.</div>`}</section><section class="card panel"><div class="eyebrow">Shared room</div><h3>Answer every roommate</h3><p class="sub">Every matched roommate can be answered independently. Your answer is also visible later to that roommate for confirmation or disagreement.</p><div class="roommate-list">${rms.length?rms.map(r=>{const rec=attendanceRecord(r.roll,date),mine=reportState(r.roll,s.roll,date);return `<div class="roommate-attendance-row"><div class="roommate-main"><div>${attendanceDot(rec.selfStatus,r.name+': '+r.selfStatus)}<div><b>${esc(r.name)}</b><span>${esc(r.roll)} · Self: <strong>${esc(rec.selfStatus)}</strong></span><small>Your answer: ${mine?`<strong>${esc(mine.status)}</strong> · ${esc(mine.decision)}`:'Not answered'}</small></div></div><div class="roommate-answer-dots">${attendanceDot(rec.selfStatus,'Self: '+rec.selfStatus)}${attendanceDot(mine?.status||'Not answered','Your answer: '+(mine?.status||'Not answered'))}</div><div class="roommate-actions"><button class="btn good small-btn" data-room-report="${esc(r.roll)}" data-room-status="Present">Present</button><button class="btn secondary small-btn" data-room-report="${esc(r.roll)}" data-room-status="Absent">Absent</button></div></div>`}).join(''):empty('No room-matched students','Only the same room number + block creates a roommate relationship.')}</div></section></div>`;
  }

  // Warden/Admin: block → room → every student. Do not seed fake rooms; all cards are derived from registered institutional records.
  const all=Object.values(state.students).filter(s=>s.name).sort((a,b)=>`${roomKey(a.block)}|${roomKey(a.room)}|${a.roll}`.localeCompare(`${roomKey(b.block)}|${roomKey(b.room)}|${b.roll}`));
  const present=all.filter(s=>attendanceRecord(s.roll,date).selfStatus==='Present').length,absent=all.filter(s=>attendanceRecord(s.roll,date).selfStatus==='Absent').length,unanswered=all.length-present-absent;
  const byBlock={};
  all.forEach(s=>{const bk=roomKey(s.block)||'unassigned';const blockLabel=s.block||'Unassigned block';(byBlock[bk]??={label:blockLabel,rooms:{}});const rk=roomKey(s.room)||'unassigned';(byBlock[bk].rooms[rk]??={label:s.room||'Unassigned room',members:[]}).members.push(s);});
  const blockSections=Object.values(byBlock).map(block=>{
    const roomSections=Object.values(block.rooms).map(g=>{
      const members=g.members.sort((a,b)=>a.roll.localeCompare(b.roll));
      return `<section class="room-att-card"><div class="section-head"><div><div class="eyebrow">ROOM</div><h3>${esc(g.label)}</h3><p class="sub">${members.length} member${members.length===1?'':'s'} · ${esc(block.label)}</p></div><div class="attendance-roster compact-roster">${members.map(m=>{
  const r=attendanceRecord(m.roll,date);
  const label=r.selfStatus==='Not marked'?'Not answered':r.selfStatus;
  const tone=r.selfStatus==='Present'?'present':r.selfStatus==='Absent'?'absent':'pending';
  return `<div class="attendance-roster-item ${tone}">${attendanceDot(r.selfStatus,m.name+': '+label)}<span class="roster-name">${esc(m.name)}</span><span class="roster-status">${esc(label)}</span></div>`;
}).join('')}</div></div><div class="attendance-room-people">${members.map(m=>{
        const r=attendanceRecord(m.roll,date),peers=members.filter(x=>x.roll!==m.roll);
        const reportDots=peers.map(peer=>{
  const rep=reportState(m.roll,peer.roll,date);
  const label=rep?.status||'Not answered';
  const tone=label==='Present'?'present':label==='Absent'?'absent':'pending';
  return `<span class="room-report-chip ${tone}">${attendanceDot(label,`${peer.name}: ${label}`)}<span>${esc(peer.name)}</span><small>${esc(label)}</small></span>`;
}).join('');
        const answered=peers.filter(x=>reportState(m.roll,x.roll,date)).length,confirmed=peers.filter(x=>reportState(m.roll,x.roll,date)?.decision==='confirmed').length;
        return `<div class="warden-att-row warden-att-row-rich"><div class="warden-person"><div>${attendanceDot(r.selfStatus,m.name+': '+r.selfStatus)}<div><b>${esc(m.name)}</b><span>${esc(m.roll)}</span><small>Self attendance: ${esc(r.selfStatus)}</small></div></div><span class="badge ${attendanceStatusClass(r.selfStatus)}">${esc(r.selfStatus)}</span></div><div class="warden-report-panel"><span class="report-title">Roommate answers about ${esc(m.name)}</span><div class="room-report-dots">${reportDots || `<span class="sub">No roommates</span>`}</div><small>${answered}/${peers.length} roommate answers · ${confirmed} confirmed</small></div></div>`;
      }).join('')}</div></section>`;
    }).join('');
    return `<section class="block-attendance-section"><div class="block-attendance-head"><div><div class="eyebrow">BLOCK</div><h2>${esc(block.label)}</h2><p class="sub">Every registered room in this block is shown separately.</p></div><div class="block-count">${Object.keys(block.rooms).length} room${Object.keys(block.rooms).length===1?'':'s'}</div></div><div class="attendance-room-grid">${roomSections}</div></section>`;
  }).join('');
  return `<section class="card panel"><div class="section-head"><div><div class="eyebrow">${roles[role]}</div><h3>Hostel attendance · ${dateFmt(date)}</h3><p class="sub">Green = Present · red = Absent · grey = Not answered. Every block and room is separated, and every student's self mark plus roommate answers remain visible.</p></div></div>${stats([["Present",String(present),"Self attendance"],["Absent",String(absent),"Self attendance"],["Not answered",String(unanswered),"No self-mark yet"]])}<div class="attendance-blocks">${blockSections||empty('No students','No student profiles have been registered yet.')}</div></section>`;
}
function markAttendance(status){const s=currentStudent();if(!s)return;const d=today();state.attendance[d]=state.attendance[d]||{};const r=attendanceRecord(s.roll,d);if(r.selfStatus!=='Not marked')return toast('Your self-attendance is already recorded for today');r.selfStatus=status;r.selfMarkedAt=nowIso();state.attendance[d][studentKey(s.roll)]=r;save();toast(`Attendance marked ${status}`);renderApp();}
function roommateReport(targetRoll,status){const source=currentStudent(),target=studentByRoll(targetRoll);if(!source||!target)return;const d=today();state.attendance[d]=state.attendance[d]||{};const r=attendanceRecord(target.roll,d);r.reports[source.roll]={status,decision:'pending',reportedAt:nowIso()};state.attendance[d][studentKey(target.roll)]=r;save();toast(`Your ${status} answer for ${target.name} was saved`);renderApp();}
function decideAttendance(targetRoll,decision){const s=currentStudent(),r=attendanceRecord(s.roll,today()),rep=r.reports?.[studentKey(targetRoll)];if(!rep)return;rep.decision=decision;rep.decidedAt=nowIso();state.attendance[today()][studentKey(s.roll)]=r;save();toast(decision==='confirmed'?'Roommate report confirmed':'Roommate report marked as disagreed');renderApp();}
function outing(){const s=currentStudent();return `<div class="grid two"><section class="card panel"><h3>Student gate pass</h3><p class="sub">Use one pass for going out without a parent. Delivery / parcel is a reason, not a separate pass.</p><form id="outForm"><div class="grid two"><div class="field"><label>Reason *</label><select id="reason"><option>Food court</option><option>Delivery / parcel</option><option>Essential item</option><option>Pharmacy / medical</option><option>Going home</option><option>Emergency</option><option>Other</option></select></div><div class="field"><label>Destination *</label><input id="dest" required placeholder="Place / address"></div><div class="field"><label>Exit date *</label><input id="date" type="date" value="${today()}" required></div><div class="field"><label>Expected exit time *</label><input id="exitTime" type="time" required></div><div class="field"><label>Expected return date *</label><input id="returnDate" type="date" value="${today()}" required></div><div class="field"><label>Expected return time *</label><input id="returnTime" type="time" required></div><div class="field full"><label>Reason / details</label><textarea id="details" placeholder="Why are you going? Add required details for late weekday movements or home travel."></textarea></div></div><div class="helper"><b>Weekday rule:</b> after 5:40 PM, details are required. Weekend and holiday passes are also supported.</div><div class="actions"><button class="btn primary">Submit gate pass</button></div></form></section><section class="card panel"><h3>Approval sequence</h3><p class="sub">You see your own request timeline only.</p><div id="studentRoutePreview">${timelinePreview("studentOuting")}</div></section></div>`;}
function applyPass(){
  const s=role==='student'?currentStudent():currentParentStudent(),gs=guardiansOf(s);if(!s)return empty('No linked student','Log in again with the correct student roll number.');
  const selectedId=applyGuardianId || (role==='parent'?currentParent.guardianId:gs[0]?.id||'');
  return `<div class="grid two"><section class="card panel"><div class="eyebrow">${role==='student'?'Student workspace · Parent application':'Parent / Guardian'}</div><h3>Request a parent gate pass</h3><p class="sub">The parent pass is independent. Student or parent can submit it. For parent pickup, the linked student movement pass is created automatically.</p><form id="visitorForm"><div class="field"><label>Registered parent / guardian *</label><select id="pguardian">${gs.map(g=>`<option value="${esc(g.id)}" ${g.id===selectedId?'selected':''}>${esc(g.name)} · ${esc(g.relationship)}</option>`).join('')}</select></div><div class="field"><label>Request type *</label><select id="ptype"><option value="parentVisit">Parent / guardian visit</option><option value="parentPickup">Parent taking student home</option></select></div><div class="gate-exception-box"><label class="gate-exception-row"><input id="pforgot" type="checkbox"><span><b>Forgot to take the pass at the college gate</b><small>Parent is already inside the hostel area. The request starts at Hostel Security.</small></span></label></div><div class="grid two"><div class="field"><label>Entry date *</label><input id="pdate" type="date" value="${today()}" required></div><div class="field"><label>Expected entry time *</label><input id="pentry" type="time" required></div><div class="field"><label>Expected exit date *</label><input id="pexitDate" type="date" value="${today()}" required></div><div class="field"><label>Expected exit time *</label><input id="pexit" type="time" required></div></div><div class="field full"><label>Notes</label><textarea id="pnotes" placeholder="Purpose / details"></textarea></div><div id="guardianPreview"></div><div class="actions"><button class="btn primary">Submit parent pass</button></div></form></section><section class="card panel"><h3>What happens next</h3><p class="sub">Only the next responsible role receives the request.</p><div id="parentRoutePreview">${timelinePreview({kind:'parentVisit',stage:'request'})}</div><div class="notice" style="margin-top:16px"><b>Normal pickup:</b> College Security entry → Hostel Security → Warden → College Security exit.<br><b>Normal visit:</b> College Security entry → Warden → College Security exit.<br><b>Forgot pass:</b> Hostel Security → Warden → College Security exit.</div></section></div>`;
}
function timelinePreview(kindOrPass){return timelineHtml(typeof kindOrPass==='string'?{kind:kindOrPass,stage:'request'}:kindOrPass);}
function passes(){const list=role==='student'?activePassesForStudent():activePassesForParent();return `<section class="card panel"><div class="section-head"><div><div class="eyebrow">${roles[role]}</div><h3>Active gate passes</h3><p class="sub">Completed movements leave this page and remain available in History.</p></div><button class="btn secondary" data-go="history">Open history</button></div>${list.length?`<div class="pass-grid">${list.map(passCard).join('')}</div>`:empty('No active passes','Create a request to see its live sequence here.')}</section>`;}
function history(){const list=role==='student'?historyPassesForStudent():role==='parent'?historyPassesForParent():state.passes.filter(p=>['completed','rejected','cancelled'].includes(p.stage)).sort((a,b)=>String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt)));return `<section class="card panel"><div class="section-head"><div><div class="eyebrow">History</div><h3>Past movement records</h3><p class="sub">Older entry / exit details remain here, outside active workflow.</p></div></div>${list.length?`<div class="pass-grid">${list.map(passCard).join('')}</div>`:empty('No history yet','Completed and rejected requests will appear here.')}</section>`;}
function passCard(p){const s=studentByRoll(p.studentRoll),guardian=s?.guardians?.find(g=>g.id===p.guardianId),linked=p.linkedStudentPassId?state.passes.find(x=>x.id===p.linkedStudentPassId):null;return `<article class="pass-card"><div class="pass-top"><div><div class="eyebrow">${p.kind==='studentOuting'?'STUDENT GATE PASS':p.kind==='parentPickup'?'PARENT PICKUP':'PARENT / VISITOR PASS'}</div><h3>${esc(p.title)}</h3><small>${esc(p.id)}</small></div><div class="qr-placeholder"><span>QR</span></div></div><div class="grid two pass-details"><div><span>Student</span><b>${esc(s?.name||p.studentRoll)}</b></div><div><span>Roll number</span><b>${esc(p.studentRoll)}</b></div><div><span>Start</span><b>${esc(p.entryDate||p.exitDate||p.date||'—')} · ${esc(p.entryTime||p.exitTime||'')}</b></div><div><span>Return / exit</span><b>${esc(p.returnDate||p.exitDate||'')} · ${esc(p.returnTime||p.exitTime||p.exitTime||'')}</b></div><div><span>Purpose</span><b>${esc(p.reason||p.title)}</b></div><div><span>Status</span>${statusBadge(p)}</div>${guardian?`<div><span>Guardian</span><b>${esc(guardian.name)} · ${esc(guardian.relationship)}</b></div>`:''}${p.linkedStudentPassId?`<div><span>Linked student pass</span><b>${esc(p.linkedStudentPassId)}${linked?' · linked':''}</b></div>`:''}</div>${timelineHtml(p)}<div class="pass-events">${eventHistoryForPass(p.id).slice(0,6).map(e=>`<div><span>${esc(dateTimeFmt(e.time))}</span><b>${esc(e.event)}</b><small>${esc(e.actor||e.point||'')}</small></div>`).join('')}</div></article>`;}
function eventHistoryForPass(id){return state.events.filter(e=>e.passId===id).sort((a,b)=>String(b.time).localeCompare(String(a.time)));}
function wardenQueue(){return state.passes.filter(p=>(p.kind==='studentOuting'&&p.stage==='request')||(p.kind==='parentPickup'&&p.stage==='hostelVerify')||(p.kind==='parentVisit'&&p.stage==='collegeIn')||((p.kind==='parentPickup'||p.kind==='parentVisit')&&p.gateException&&p.stage==='hostelVerify'));}
function approvals(){if(role!=='warden')return empty('Not available','Only the Warden workspace can approve or reject requests.');const queue=wardenQueue();return `<section class="card panel"><div class="section-head"><div><h3>Warden approval queue</h3><p class="sub">Only requests whose next workflow stage is Warden are visible here.</p></div></div>${queue.length?`<div class="approval-list">${queue.map(p=>{const st=studentByRoll(p.studentRoll),g=st?.guardians?.find(x=>x.id===p.guardianId);return `<div class="approval-row"><div><span class="eyebrow">${p.kind==='studentOuting'?'STUDENT':p.kind==='parentPickup'?'PARENT PICKUP':'PARENT / VISITOR'}</span><h4>${esc(p.title)}</h4><p>${esc(st?.name||p.studentRoll)} · ${esc(p.studentRoll)} · Room ${esc(st?.room||'—')} · ${esc(st?.block||'—')}</p><p>${esc(p.reason||p.notes||'')}</p>${g?`<div class="guardian-preview-card"><img src="${esc(g.photo)}" data-photo="${esc(g.photo)}" data-name="${esc(g.name)}"><div><b>${esc(g.name)}</b><span>${esc(g.relationship)} · ${esc(g.phone)}</span></div></div>`:''}</div><div class="approval-actions"><button class="btn good" data-decision="${esc(p.id)}" data-status="approved">Approve</button><button class="btn secondary" data-decision="${esc(p.id)}" data-status="rejected">Reject</button></div></div>`}).join('')}</div>`:empty('No pending requests','Warden sees only the requests currently waiting for Warden approval.')}</section>`;}
function decide(reqId,status){const p=state.passes.find(x=>x.id===reqId);if(!p||role!=='warden')return;if(!wardenQueue().some(x=>x.id===reqId))return toast('This request is not currently at the Warden stage');if(status==='approved'){p.stage='warden';p.updatedAt=nowIso();addEvent(p,'Warden approved','Warden','Warden');if(p.kind==='parentPickup')syncLinkedStudentPass(p,'warden','Linked student home pass approved','Warden');toast('Approved — moved to next checkpoint');}else{p.stage='rejected';p.updatedAt=nowIso();addEvent(p,'Request rejected','Warden','Warden');}save();renderApp();}
function verify(){if(role!=='hostelSecurity'&&role!=='collegeSecurity')return empty('Security only','Open this page from a security workspace.');const ready=role==='hostelSecurity'?hostelReadyPasses():collegeReadyPasses();return `<section class="card panel"><h3>${role==='hostelSecurity'?'Hostel':'College / Main Gate'} verification</h3><p class="sub">Only the next checkpoint for this team is visible.</p><div class="searchbar" style="display:flex;gap:8px"><input id="verifyQ" placeholder="Search by pass ID, roll number, student, room or guardian"><button class="btn primary" id="verifyBtn">Find</button></div><div id="verifyResult" style="margin-top:16px">${verificationResults(ready)}</div></section>`;}
function verificationResults(list){return list.length?list.map(p=>verificationCard(p)).join(''):empty('No passes at this checkpoint','Earlier and later stages are hidden from this role.');}
function verificationCard(p){const s=studentByRoll(p.studentRoll),g=s?.guardians?.find(x=>x.id===p.guardianId);return `<div class="helper" style="margin-bottom:12px"><div class="person-verify"><div>${p.kind!=='studentOuting'&&g?.photo?`<img src="${esc(g.photo)}" data-photo="${esc(g.photo)}" data-name="${esc(g.name)}">`:s?.photo?`<img src="${esc(s.photo)}" data-photo="${esc(s.photo)}" data-name="${esc(s.name)}">`:''}</div><div><b>${esc(p.kind==='studentOuting'?s?.name:g?.name||p.title)}</b><p class="sub" style="margin:4px 0">${esc(p.kind)} · ${esc(p.studentRoll)} · ${esc(p.id)}</p><p>${esc(p.reason||p.title||'')}</p>${g?`<p><b>${esc(g.name)}</b> · ${esc(g.relationship)} · ${esc(g.phone)}</p>`:''}<div class="actions" style="margin-top:10px">${securityActions(p)}</div></div></div></div>`;}
function securityActions(p){if(role==='collegeSecurity'){if(p.kind==='parentVisit'&&p.stage==='request'&&!p.gateException)return `<button class="btn good" data-sec-action="collegeEntry" data-pass="${esc(p.id)}">Record college entry</button>`;if(p.kind==='parentPickup'&&p.stage==='request'&&!p.gateException)return `<button class="btn good" data-sec-action="collegeEntry" data-pass="${esc(p.id)}">Record parent entry</button>`;if(p.kind==='studentOuting'&&p.stage==='hostelVerify')return `<button class="btn good" data-sec-action="collegeExit" data-pass="${esc(p.id)}">Record college OUT</button>`;if(p.kind==='studentOuting'&&p.stage==='collegeOut')return `<button class="btn good" data-sec-action="collegeReturn" data-pass="${esc(p.id)}">Record college IN</button>`;if((p.kind==='parentVisit'||p.kind==='parentPickup')&&p.stage==='warden')return `<button class="btn good" data-sec-action="collegeExit" data-pass="${esc(p.id)}">${p.kind==='parentPickup'?'Record final student + parent exit':'Record visitor exit'}</button>`;return '';}if(p.kind==='studentOuting'&&p.stage==='warden')return `<button class="btn good" data-sec-action="hostelVerify" data-pass="${esc(p.id)}">Verify hostel OUT</button>`;if(p.kind==='studentOuting'&&p.stage==='hostelVerify'&&!requiresCampusGate(p)&&p.hostelOutboundAt)return `<button class="btn good" data-sec-action="hostelReturn" data-pass="${esc(p.id)}">Confirm hostel return</button>`;if(p.kind==='studentOuting'&&p.stage==='collegeIn')return `<button class="btn good" data-sec-action="hostelReturn" data-pass="${esc(p.id)}">Confirm hostel return</button>`;if((p.kind==='parentPickup'||p.kind==='parentVisit')&&p.gateException&&p.stage==='request')return `<button class="btn good" data-sec-action="hostelVerify" data-pass="${esc(p.id)}">Verify parent at hostel</button>`;if(p.kind==='parentPickup'&&p.stage==='collegeIn')return `<button class="btn good" data-sec-action="hostelVerify" data-pass="${esc(p.id)}">Verify hostel arrival</button>`;return '';}
function hostelReadyPasses(){return state.passes.filter(p=>(p.kind==='studentOuting'&&(['warden','collegeIn'].includes(p.stage)||(p.stage==='hostelVerify'&&!requiresCampusGate(p))))||(p.kind==='parentPickup'&&p.stage==='collegeIn')||((p.kind==='parentPickup'||p.kind==='parentVisit')&&p.gateException&&p.stage==='request'));}
function collegeReadyPasses(){return state.passes.filter(p=>(p.kind==='parentVisit'&&['request','warden'].includes(p.stage)&&!p.gateException)||(p.kind==='parentPickup'&&['request','warden'].includes(p.stage)&&!p.gateException)||(p.kind==='studentOuting'&&requiresCampusGate(p)&&['hostelVerify','collegeOut'].includes(p.stage))||((p.kind==='parentVisit'||p.kind==='parentPickup')&&p.gateException&&p.stage==='warden'));}
function outsidePasses(){return state.passes.filter(p=>p.kind==='studentOuting'&&p.stage==='collegeOut');}
function syncLinkedStudentPass(p,newStage,eventText,point){if(!p.linkedStudentPassId)return;const linked=state.passes.find(x=>x.id===p.linkedStudentPassId);if(!linked)return;if(newStage==='parentArrived'){linked.stage='collegeIn';linked.lastLinkedEvent='Parent entered college gate';linked.updatedAt=nowIso();addEvent(linked,eventText,'System',point);return;}if(newStage==='hostelVerify'&&['request','warden','collegeIn'].includes(linked.stage)){linked.stage='hostelVerify';linked.updatedAt=nowIso();addEvent(linked,eventText,'System',point);return;}if(newStage==='warden'&&['request','hostelVerify'].includes(linked.stage)){linked.stage='warden';linked.updatedAt=nowIso();addEvent(linked,eventText,'System',point);return;}if(newStage==='collegeOut'&&['request','warden','hostelVerify'].includes(linked.stage)){linked.stage='collegeOut';linked.updatedAt=nowIso();addEvent(linked,eventText,'System',point);return;}if(newStage==='completed'){linked.stage='completed';linked.updatedAt=nowIso();addEvent(linked,eventText,'System',point);}}
function securityAction(passId,action){const p=state.passes.find(x=>x.id===passId);if(!p)return;if(role!=='hostelSecurity'&&role!=='collegeSecurity')return;
  if(role==='collegeSecurity'&&action==='collegeEntry'&&p.stage==='request'&&['parentVisit','parentPickup'].includes(p.kind)){p.stage='collegeIn';p.updatedAt=nowIso();addEvent(p,'College Security entry recorded','College Security','College main gate');if(p.kind==='parentPickup')syncLinkedStudentPass(p,'parentArrived','Parent entered college gate','College main gate');save();toast(p.kind==='parentPickup'?'Parent entry recorded — next is Hostel Security':'Visitor entry recorded — next is Warden');renderApp();return;}
  if(role==='hostelSecurity'&&action==='hostelVerify'&&p.kind==='studentOuting'&&p.stage==='warden'){p.stage='hostelVerify';p.hostelOutboundAt=nowIso();p.updatedAt=nowIso();addEvent(p,'Hostel Security verified outbound movement','Hostel Security','Hostel gate');save();toast(requiresCampusGate(p)?'Hostel verification complete — next is College Security':'Hostel verification complete — return at Hostel Security');renderApp();return;}
  if(role==='hostelSecurity'&&action==='hostelVerify'&&p.kind==='parentPickup'&&p.stage==='collegeIn'){p.stage='hostelVerify';p.updatedAt=nowIso();addEvent(p,'Hostel Security verified parent arrival','Hostel Security','Hostel gate');syncLinkedStudentPass(p,'hostelVerify','Linked student pass moved to Hostel Security','Hostel gate');save();toast('Hostel verification complete — next is Warden');renderApp();return;}
  if(role==='hostelSecurity'&&action==='hostelVerify'&&(p.kind==='parentPickup'||p.kind==='parentVisit')&&p.gateException&&p.stage==='request'){p.stage='hostelVerify';p.updatedAt=nowIso();addEvent(p,'Parent already inside hostel area — hostel verification recorded','Hostel Security','Hostel gate');syncLinkedStudentPass(p,'hostelVerify','Linked student pass moved to Hostel Security','Hostel gate');save();toast('Hostel verification complete — next is Warden');renderApp();return;}
  if(role==='warden'&&p.kind==='parentVisit'&&p.stage==='collegeIn'){p.stage='warden';p.updatedAt=nowIso();addEvent(p,'Warden approved visitor','Warden','Warden');save();toast('Visitor approved — next is College Security exit');renderApp();return;}
  if(role==='warden'&&p.kind==='parentPickup'&&p.stage==='hostelVerify'){p.stage='warden';p.updatedAt=nowIso();addEvent(p,'Warden approved parent pickup','Warden','Warden');syncLinkedStudentPass(p,'warden','Linked student home pass approved','Warden');save();toast('Parent pickup approved — next is College Security exit');renderApp();return;}
  if(role==='collegeSecurity'&&action==='collegeExit'&&p.kind==='studentOuting'&&p.stage==='hostelVerify'&&requiresCampusGate(p)){p.stage='collegeOut';p.updatedAt=nowIso();addEvent(p,'College OUT recorded','College Security','College main gate');save();toast('College OUT recorded');renderApp();return;}
  if(role==='collegeSecurity'&&action==='collegeReturn'&&p.kind==='studentOuting'&&p.stage==='collegeOut'){p.stage='collegeIn';p.updatedAt=nowIso();addEvent(p,'College IN recorded','College Security','College main gate');save();toast('College IN recorded — next is Hostel Security');renderApp();return;}
  if(role==='hostelSecurity'&&action==='hostelReturn'&&p.kind==='studentOuting'&&p.stage==='collegeIn'){p.stage='hostelReturn';p.updatedAt=nowIso();addEvent(p,'Hostel return recorded','Hostel Security','Hostel gate');p.stage='completed';p.updatedAt=nowIso();addEvent(p,'Movement completed','Hostel Security','Hostel gate');save();toast('Student return completed');renderApp();return;}
  if(role==='hostelSecurity'&&action==='hostelReturn'&&p.kind==='studentOuting'&&p.stage==='hostelVerify'&&!requiresCampusGate(p)){p.stage='hostelReturn';p.updatedAt=nowIso();addEvent(p,'Hostel return recorded','Hostel Security','Hostel gate');p.stage='completed';p.updatedAt=nowIso();addEvent(p,'Movement completed','Hostel Security','Hostel gate');save();toast('Student movement completed');renderApp();return;}
  if(role==='collegeSecurity'&&action==='collegeExit'&&p.kind==='parentVisit'&&p.stage==='warden'){p.stage='completed';p.updatedAt=nowIso();addEvent(p,'Parent / visitor exit recorded','College Security','College main gate');save();toast('Visitor movement completed');renderApp();return;}
  if(role==='collegeSecurity'&&action==='collegeExit'&&p.kind==='parentPickup'&&p.stage==='warden'){p.stage='completed';p.updatedAt=nowIso();addEvent(p,'Parent + student exit recorded','College Security','College main gate');syncLinkedStudentPass(p,'completed','Linked student home movement completed','College main gate');save();toast('Parent pickup completed');renderApp();return;}
}
function students(){return `<section class="card panel"><h3>Student directory</h3><p class="sub">Only registered student records are listed. Roommates are derived from room + block.</p>${Object.values(state.students).length?`<div class="attendance-table">${Object.values(state.students).map(s=>`<div class="attendance-table-row"><b>${esc(s.name)}</b><span>${esc(s.roll)}</span><span>Room ${esc(s.room)} · ${esc(s.block)}</span><span>${guardiansOf(s).length}/6 guardians</span></div>`).join("")}</div>`:empty("No students","No student profiles registered.")}</section>`;}
function live(){const active=state.passes.filter(p=>!["completed","rejected","cancelled","request"].includes(p.stage));return `${stats([["Active movements",active.length,"Current records only"],["Outside",outsidePasses().length,"College OUT recorded"],["Students",Object.keys(state.students).length,"Unique identities"]])}<section class="section card panel"><h3>Live movement</h3><p class="sub">Old records do not remain in live view.</p>${active.length?`<div class="pass-grid">${active.map(passCard).join("")}</div>`:empty("No active movements","Completed movements are available in History / Logs.")}</section>`;}
function logs(){const events=state.events.filter(e=>e.event);return `<section class="card panel"><h3>Entry / exit history</h3><p class="sub">Historical gate events remain here after a movement leaves active queues.</p>${events.length?`<table class="table"><thead><tr><th>Time</th><th>Student</th><th>Event</th><th>Pass</th><th>Point</th></tr></thead><tbody>${events.map(e=>`<tr><td>${esc(dateTimeFmt(e.time))}</td><td>${esc(e.studentRoll)}</td><td>${esc(e.event)}</td><td>${esc(e.passId)}</td><td>${esc(e.point)}</td></tr>`).join("")}</tbody></table>`:empty("No history","Gate events will be stored here.")}</section>`;}
function profiles(){return `<section class="card panel"><h3>Profiles</h3><p class="sub">Unique student identities keyed by roll number; no profile is copied into another student.</p><div class="grid three">${Object.values(state.students).map(s=>`<div class="card panel"><div style="display:flex;align-items:center;gap:12px">${s.photo?`<img class="student-linked-photo" src="${esc(s.photo)}">`:""}<div><h3>${esc(s.name)}</h3><p class="sub">${esc(s.roll)} · Room ${esc(s.room)} · ${esc(s.block)}</p></div></div></div>`).join("")||empty("No profiles","Students must register their own institutional identity.")}</div></section>`;}
function rules(){return `<div class="grid two"><section class="card panel"><h3>Movement rules</h3><div class="rule" style="display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--line);font-size:10px"><span>Monday–Friday after 5:40 PM</span><b>Gate pass required + details</b></div><div class="rule" style="display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--line);font-size:10px"><span>Saturday / Sunday</span><b>Gate pass required</b></div><div class="rule" style="display:flex;justify-content:space-between;padding:12px 0;font-size:10px"><span>Holidays</span><b>Gate pass required</b></div></section><section class="card panel"><h3>Visibility separation</h3><div class="rule" style="padding:12px 0;border-bottom:1px solid var(--line)"><b>Warden</b><span>Only pending approvals</span></div><div class="rule" style="padding:12px 0;border-bottom:1px solid var(--line)"><b>Hostel Security</b><span>Only hostel-ready passes</span></div><div class="rule" style="padding:12px 0"><b>College Security</b><span>Only college-ready active passes</span></div></section></div>`;}
function empty(a,b){return `<div class="empty"><div style="font-size:26px;margin-bottom:6px">◌</div><b>${esc(a)}</b><div>${esc(b)}</div></div>`;}

function bindScreen(){
  document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>{view=b.dataset.go;renderApp();});
  document.querySelectorAll("[data-photo]").forEach(img=>enablePhoto(img));
  $("#saveProfile")?.addEventListener("click",()=>{const s=currentStudent();Object.assign(s,{phone:$("#sphone").value.trim(),name:$("#sname").value.trim(),department:$("#sdept").value.trim(),year:$("#syear").value.trim(),semester:$("#ssem").value.trim(),room:$("#sroom").value.trim(),block:$("#sblock").value.trim()});if(!studentReady(s))return toast("Complete required profile details and photo");save();toast("Student profile saved");renderApp();});
  $("#changeProfilePhoto")?.addEventListener("click",()=>$("#profilePhoto").click());
  $("#profilePhoto")?.addEventListener("change",e=>photo(e.target.files[0],v=>{currentStudent().photo=v;save();renderApp();}));
  $("#addGuardian")?.addEventListener("click",addGuardian);$("#addGuardianTop")?.addEventListener("click",addGuardian);
  document.querySelectorAll("[data-edit-g]").forEach(b=>b.onclick=e=>{e.stopPropagation();openGuardianEditor(currentStudent()||currentParentStudent(),+b.dataset.editG);});
  document.querySelectorAll("[data-change-g]").forEach(b=>b.onclick=e=>{e.stopPropagation();const s=currentStudent()||currentParentStudent();openGuardianEditor(s,+b.dataset.changeG);});
  document.querySelectorAll("[data-rm-g]").forEach(b=>b.onclick=e=>{e.stopPropagation();const s=currentStudent()||currentParentStudent();s.guardians.splice(+b.dataset.rmG,1);if(role==='parent'&&s.guardians.length&&!s.guardians.find(g=>g.id===currentParent.guardianId))currentParent.guardianId=s.guardians[0].id;save();toast("Guardian removed");renderApp();});
  document.querySelectorAll("[data-parent-detail]").forEach(b=>b.onclick=()=>openParentDetail((currentStudent()||currentParentStudent()).guardians[+b.dataset.parentDetail], currentStudent()||currentParentStudent()));
  document.querySelectorAll("[data-apply-g]").forEach(b=>b.onclick=e=>{e.stopPropagation();applyGuardianId=b.dataset.applyG;view="apply";renderApp();});
  $("#outForm")?.addEventListener("submit",e=>{e.preventDefault();const s=currentStudent();const reason=$("#reason").value,dest=$("#dest").value.trim(),date=$("#date").value,exitTime=$("#exitTime").value,returnDate=$("#returnDate").value,returnTime=$("#returnTime").value,detail=$("#details").value.trim();if(!studentReady(s))return toast("Complete student profile first");if(!reason||!dest||!date||!exitTime||!returnDate||!returnTime)return toast("Complete all dates and times");if(new Date(`${returnDate}T${returnTime}`)<=new Date(`${date}T${exitTime}`))return toast("Return must be after exit");if(isWeekdayLate(date,exitTime)&&!detail)return toast("After 5:40 PM on weekdays, details are required");const p={id:newId("PASS"),kind:"studentOuting",studentRoll:s.roll,studentSnapshot:{name:s.name,roll:s.roll,room:s.room,block:s.block,photo:s.photo},reason,destination:dest,exitDate:date,exitTime,returnDate,returnTime,details:detail,title:`Student movement · ${reason}`,stage:"request",createdAt:nowIso(),updatedAt:nowIso()};state.passes.unshift(p);save();toast("Student gate-pass request submitted");view="passes";renderApp();});
  $("#visitorForm")?.addEventListener("submit",e=>{e.preventDefault();const s=role==='student'?currentStudent():currentParentStudent(),g=s?.guardians?.find(x=>x.id===$("#pguardian").value);if(!s||!g)return toast("Guardian/student link is not available");const type=$("#ptype").value,gateException=!!$("#pforgot")?.checked,entryDate=$("#pdate").value,entry=$("#pentry").value,exitDate=$("#pexitDate").value,exit=$("#pexit").value;if(!entryDate||!entry||!exitDate||!exit)return toast("Complete all dates and times");if(new Date(`${exitDate}T${exit}`)<=new Date(`${entryDate}T${entry}`))return toast("Exit must be after entry");const p={id:newId("PASS"),kind:type,studentRoll:s.roll,guardianId:g.id,guardianSnapshot:{name:g.name,relationship:g.relationship,phone:g.phone,photo:g.photo},entryDate,entryTime:entry,exitDate,exitTime:exit,notes:$("#pnotes").value.trim(),linkedStudentPassId:"",gateException,title:type==='parentPickup'?'Parent taking student home':'Parent / guardian visit',stage:"request",createdAt:nowIso(),updatedAt:nowIso()};state.passes.unshift(p);addEvent(p,gateException?"Parent request submitted from hostel area — pass forgotten":"Parent request submitted",role==='student'?'Student':'Parent / Guardian',gateException?'Hostel gate':'Parent workspace');if(type==='parentPickup'){const linked={id:newId("PASS"),kind:"studentOuting",studentRoll:s.roll,studentSnapshot:{name:s.name,roll:s.roll,room:s.room,block:s.block,photo:s.photo},reason:"Going home",destination:"With parent / guardian",exitDate:entryDate,exitTime:entry,returnDate:exitDate,returnTime:exit,details:`Linked automatically to parent pickup ${p.id}`,linkedParentPassId:p.id,gateException,title:`Student home movement · With ${g.name}`,stage:"request",createdAt:nowIso(),updatedAt:nowIso()};p.linkedStudentPassId=linked.id;state.passes.unshift(linked);addEvent(linked,gateException?"Student pass auto-created — parent already at hostel":"Student pass auto-created from parent pickup","System","Linked parent request");}save();toast(gateException?(type==='parentPickup'?"Parent pass submitted — starts at Hostel Security; linked student pass created":"Parent pass submitted — starts at Hostel Security"):type==='parentPickup'?"Parent pass submitted — linked student pass created automatically":"Parent pass submitted");applyGuardianId='';view="passes";renderApp();});
  const refreshParentRoute=()=>{const kind=$("#ptype")?.value||"parentVisit",gateException=!!$("#pforgot")?.checked;const box=$("#parentRoutePreview");if(box)box.innerHTML=timelinePreview({kind,stage:"request",gateException});};
  $("#ptype")?.addEventListener("change",refreshParentRoute);
  $("#pforgot")?.addEventListener("change",refreshParentRoute);
  const syncGuardianPreview=()=>{const s=currentParentStudent(),g=s?.guardians?.find(x=>x.id===$("#pguardian")?.value),box=$("#guardianPreview");if(!box||!g)return;box.innerHTML=`<div class="guardian-preview-card">${g.photo?`<img src="${esc(g.photo)}" data-photo="${esc(g.photo)}" data-name="${esc(g.name)}">`:`<div class="avatar">+</div>`}<div><b>${esc(g.name)}</b><span>${esc(g.relationship)} · ${esc(g.phone)}</span><small>Registered guardian photo attached automatically.</small></div></div>`;document.querySelectorAll("#guardianPreview [data-photo]").forEach(enablePhoto);};
  $("#pguardian")?.addEventListener("change",()=>{currentParent.guardianId=$("#pguardian").value;syncGuardianPreview();});syncGuardianPreview();
  document.querySelectorAll("[data-decision]").forEach(b=>b.onclick=()=>decide(b.dataset.decision,b.dataset.status));
  $("#verifyBtn")?.addEventListener("click",()=>doSearch("#verifyQ","#verifyResult"));
  $("#markAttendance")?.addEventListener("click",()=>markAttendance($("#attendanceStatus").value));
  document.querySelectorAll("[data-room-report]").forEach(b=>b.onclick=()=>roommateReport(b.dataset.roomReport,b.dataset.roomStatus));
  document.querySelectorAll("[data-att-confirm]").forEach(b=>b.onclick=()=>decideAttendance(b.dataset.attConfirm,'confirmed'));
  document.querySelectorAll("[data-att-disagree]").forEach(b=>b.onclick=()=>decideAttendance(b.dataset.attDisagree,'disagreed'));
  document.querySelectorAll("[data-sec-action]").forEach(b=>b.onclick=()=>securityAction(b.dataset.pass,b.dataset.secAction));
}
function doSearch(inp,out){const q=$(inp)?.value.trim().toLowerCase();const list=role==='hostelSecurity'?hostelReadyPasses():collegeReadyPasses();const filtered=q?list.filter(p=>{const s=studentByRoll(p.studentRoll),g=s?.guardians?.find(x=>x.id===p.guardianId);return [p.id,p.studentRoll,s?.name,s?.room,s?.block,p.reason,g?.name,g?.phone].some(v=>String(v||"").toLowerCase().includes(q));}):list;$(out).innerHTML=filtered.length?filtered.map(verificationCard).join(""):empty("No checkpoint match","Only records already ready for this security team are searchable.");document.querySelectorAll("[data-photo]").forEach(enablePhoto);document.querySelectorAll("[data-sec-action]").forEach(b=>b.onclick=()=>securityAction(b.dataset.pass,b.dataset.secAction));}

function openParentDetail(g,s){if(!g||!s)return;const m=document.createElement("div");m.className="viewer";m.innerHTML=`<div class="viewer-bg"></div><div class="profile-modal"><button class="viewer-close" id="closeParent">×</button><div class="profile-modal-photo">${g.photo?`<img src="${esc(g.photo)}" data-photo="${esc(g.photo)}" data-name="${esc(g.name)}">`:`<div class="avatar">+</div>`}</div><div><div class="eyebrow">Registered parent / guardian</div><h2>${esc(g.name)}</h2><p class="sub">${esc(g.relationship)}</p><div class="detail-list"><div><span>Mobile</span><b>${esc(g.phone||"Not added")}</b></div><div><span>Linked student</span><b>${esc(s.name)}</b></div><div><span>Roll number</span><b>${esc(s.roll)}</b></div><div><span>Room / block</span><b>${esc(s.room)} · ${esc(s.block)}</b></div><div><span>Photo verification</span><b>${g.photo?'Available':'Required'}</b></div></div><div class="notice"><b>Use this profile for:</b> parent pickup, parent visit and security identity verification.</div>${(role==='student'||role==='parent')?`<div class="actions"><button class="btn primary" id="editParentFromModal">Edit profile</button></div>`:""}</div></div>`;document.body.appendChild(m);m.querySelector("#closeParent").onclick=()=>m.remove();m.querySelector(".viewer-bg").onclick=()=>m.remove();m.querySelectorAll("[data-photo]").forEach(enablePhoto);m.querySelector("#editParentFromModal")?.addEventListener("click",()=>{m.remove();openGuardianEditor(s,s.guardians.findIndex(x=>x.id===g.id));});}
function enablePhoto(img){let timer;img.onclick=e=>{e.stopPropagation();openPhoto(img.src||img.dataset.photo,img.dataset.name||"Profile photo");};img.onpointerdown=()=>timer=setTimeout(()=>openPhoto(img.src||img.dataset.photo,img.dataset.name||"Profile photo"),500);img.onpointerup=()=>clearTimeout(timer);img.onpointerleave=()=>clearTimeout(timer);img.onpointercancel=()=>clearTimeout(timer);}
function openPhoto(src,name){const v=$("#viewer");if(!v)return;$("#viewerImage").src=src;$("#viewerName").textContent=name;v.classList.remove("hidden");}
$("#viewerClose").onclick=()=>$("#viewer").classList.add("hidden");$("#viewer .viewer-bg").onclick=()=>$("#viewer").classList.add("hidden");
window.addEventListener('storage',e=>{if(e.key!==STORE)return;try{state=normalizeState(JSON.parse(e.newValue||'null'));renderApp();}catch{}});

renderApp();
