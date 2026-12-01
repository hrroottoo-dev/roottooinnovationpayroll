import { createClient } from "@supabase/supabase-js";
import "./style.css";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = SUPABASE_URL && SUPABASE_ANON_KEY
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const state = {
  session: null, profile: null, company: null, membership: null,
  employees: [], page: "dashboard", loading: false
};

const app = document.querySelector("#app");
const money = n => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0
}).format(Number(n || 0));
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[c]));
const toast = msg => {
  let el = document.querySelector(".toast");
  if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.append(el); }
  el.textContent = msg; el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 3000);
};
const isConfigured = () => !!supabase;

function renderSetup() {
  app.innerHTML = `<main class="auth-shell"><section class="auth-card">
    <div class="brand-mark">RI</div><p class="eyebrow">ROOTTOO INNOVATION</p>
    <h1>Payroll Cloud</h1><p class="muted">Supabase connection is not configured.</p>
    <p>Create a <code>.env</code> file in the project root using <code>.env.example</code>, add your project URL and anon/publishable key, then restart the development server.</p>
  </section></main>`;
}

function renderAuth() {
  app.innerHTML = `<main class="auth-shell"><section class="auth-card">
    <div class="brand-mark">RI</div><p class="eyebrow">ROOTTOO INNOVATION</p>
    <h1>Payroll Cloud</h1><p class="muted">Secure payroll and employee workspace</p>
    <div class="tabs"><button class="tab active" data-auth="signin">Sign in</button><button class="tab" data-auth="signup">Create account</button></div>
    <form id="authForm" class="stack">
      <label>Email address<input name="email" type="email" required autocomplete="email" placeholder="you@company.com"></label>
      <label>Password<input name="password" type="password" required minlength="8" autocomplete="current-password" placeholder="At least 8 characters"></label>
      <button class="btn primary" type="submit" id="authSubmit">Sign in</button>
    </form>
    <p class="small muted" id="authHint">Use your registered account to continue.</p>
    <p class="tiny muted">Your data is protected by Supabase authentication and row-level security.</p>
  </section></main>`;
  let mode = "signin";
  document.querySelectorAll("[data-auth]").forEach(b => b.addEventListener("click", () => {
    mode = b.dataset.auth;
    document.querySelectorAll("[data-auth]").forEach(x => x.classList.toggle("active", x === b));
    document.querySelector("#authSubmit").textContent = mode === "signin" ? "Sign in" : "Create account";
    document.querySelector("#authHint").textContent = mode === "signin"
      ? "Use your registered account to continue."
      : "After sign-up, verify your email if confirmation is enabled in Supabase.";
  }));
  document.querySelector("#authForm").addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(e.target), email = fd.get("email"), password = fd.get("password");
    const btn = document.querySelector("#authSubmit"); btn.disabled = true; btn.textContent = "Please wait…";
    const result = mode === "signin"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password });
    btn.disabled = false; btn.textContent = mode === "signin" ? "Sign in" : "Create account";
    if (result.error) return toast(result.error.message);
    if (mode === "signup" && !result.data.session) toast("Account created. Check your email to confirm, then sign in.");
    else await boot();
  });
}

function renderCompanySetup() {
  app.innerHTML = `<main class="auth-shell"><section class="auth-card wide">
    <div class="brand-mark">RI</div><p class="eyebrow">FIRST-TIME SETUP</p><h1>Create your company workspace</h1>
    <p class="muted">This creates a company and makes your account its Owner. You can invite team members after setup.</p>
    <form id="companyForm" class="stack">
      <label>Legal / company name<input name="name" required placeholder="Roottoo Innovation"></label>
      <label>Display name<input name="display_name" placeholder="Roottoo Innovation"></label>
      <label>Registered state<select name="state"><option value="">Select state</option>${["Karnataka","Maharashtra","Tamil Nadu","Telangana","Delhi","Other"].map(x=>`<option>${x}</option>`).join("")}</select></label>
      <label>Business email<input name="email" type="email" placeholder="hr@company.com"></label>
      <button class="btn primary">Create workspace</button>
      <button class="btn ghost" type="button" id="signout">Sign out</button>
    </form></section></main>`;
  document.querySelector("#signout").onclick = () => supabase.auth.signOut();
  document.querySelector("#companyForm").onsubmit = async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    const { error } = await supabase.rpc("create_company_workspace", {
      p_name: d.name, p_display_name: d.display_name || d.name,
      p_state: d.state || null, p_email: d.email || null
    });
    if (error) return toast(error.message);
    await boot();
  };
}

async function loadWorkspace() {
  const { data: membership, error } = await supabase.from("company_members")
    .select("company_id, role, companies(id,name,display_name,state,business_email)")
    .eq("user_id", state.session.user.id).eq("is_active", true).limit(1).maybeSingle();
  if (error) throw error;
  state.membership = membership;
  state.company = membership?.companies || null;
  if (state.company) {
    const { data, error: e2 } = await supabase.from("employees")
      .select("*").eq("company_id", state.company.id).order("created_at", { ascending: false });
    if (e2) throw e2;
    state.employees = data || [];
  }
}

function shell(content) {
  const name = state.company?.display_name || state.company?.name || "Company";
  app.innerHTML = `<div class="app-shell">
    <aside class="sidebar" id="sidebar">
      <div class="side-brand"><div class="brand-mark small-mark">RI</div><div><b>Roottoo</b><small>Payroll Cloud</small></div></div>
      <div class="company-chip">${esc(name)}</div>
      <nav>${[
        ["dashboard","▦","Dashboard"],["employees","♙","Employees"],["salary","₹","Salary structures"],
        ["attendance","◷","Attendance & leave"],["payroll","▤","Payroll processing"],
        ["compliance","⚖","Statutory setup"],["payslips","▧","Payslips"],["reports","⇩","Reports & exports"],
        ["settings","⚙","Settings"]
      ].map(([id,icon,label])=>`<button class="nav-item ${state.page===id?"active":""}" data-page="${id}"><span>${icon}</span>${label}</button>`).join("")}</nav>
      <div class="sidebar-bottom"><div class="user-mini">${esc(state.session.user.email)}<small>${esc(state.membership?.role || "Member")}</small></div><button class="nav-item" id="logout">↪ Sign out</button></div>
    </aside>
    <main class="main"><header class="topbar"><button class="mobile-menu" id="menuBtn">☰</button><div><p class="eyebrow">ROOTTOO INNOVATION</p><h2 id="pageTitle">${pageTitle(state.page)}</h2></div><div class="top-actions"><span class="online-dot">● Connected</span><span class="avatar">${esc((state.session.user.email||"R").slice(0,1).toUpperCase())}</span></div></header>
    <section class="content">${content}</section>
    <footer>© ${new Date().getFullYear()} Roottoo Innovation · Payroll Cloud</footer></main></div>`;
  document.querySelectorAll("[data-page]").forEach(b => b.onclick = () => { state.page=b.dataset.page; renderPage(); });
  document.querySelector("#logout").onclick = () => supabase.auth.signOut();
  document.querySelector("#menuBtn").onclick = () => document.querySelector("#sidebar").classList.toggle("open");
}
function pageTitle(p){return ({dashboard:"Dashboard",employees:"Employees",salary:"Salary structures",attendance:"Attendance & leave",payroll:"Payroll processing",compliance:"Statutory setup",payslips:"Payslips",reports:"Reports & exports",settings:"Settings"})[p]||"Dashboard";}

function dashboardPage() {
  const total = state.employees.reduce((s,e)=>s+Number(e.basic_salary||0),0);
  return `<div class="welcome"><div><p class="eyebrow">WORKSPACE OVERVIEW</p><h1>Welcome to ${esc(state.company.display_name || state.company.name)}</h1><p>Manage your people, salary data and payroll workflows in one place.</p></div><div class="welcome-icon">RI</div></div>
  <div class="stats-grid">
    <article class="stat-card"><span class="stat-icon">♙</span><p>Total employees</p><strong>${state.employees.length}</strong><small>Employee master records</small></article>
    <article class="stat-card"><span class="stat-icon">₹</span><p>Monthly basic salary</p><strong>${money(total)}</strong><small>Based on employee master</small></article>
    <article class="stat-card"><span class="stat-icon">▤</span><p>Payroll runs</p><strong>0</strong><small>Payroll module setup required</small></article>
    <article class="stat-card"><span class="stat-icon">⚖</span><p>Compliance</p><strong>Review</strong><small>Configure establishment rules</small></article>
  </div>
  <div class="two-col"><section class="panel"><div class="panel-head"><div><h3>Employee directory</h3><p class="muted">Latest employee records</p></div><button class="btn outline small" data-goto="employees">View all</button></div>${employeeTable(state.employees.slice(0,5))}</section>
  <section class="panel"><h3>Payroll readiness</h3><p class="muted">Complete these items before running live payroll.</p>${["Company and establishment details","Employee salary structures","Attendance and leave inputs","Statutory rules reviewed","Payroll approval workflow"].map((x,i)=>`<div class="check-row"><span class="check-number">${i+1}</span><span>${x}</span><span class="pending">Pending</span></div>`).join("")}</section></div>`;
}
function employeeTable(list) {
  if (!list.length) return `<div class="empty-state">No employees yet. Add your first employee to begin.</div>`;
  return `<div class="table-wrap"><table><thead><tr><th>Employee</th><th>Department</th><th>State</th><th>Monthly basic</th><th>Status</th></tr></thead><tbody>${list.map(e=>`<tr><td><b>${esc(e.full_name)}</b><small>${esc(e.employee_code)} · ${esc(e.designation||"")}</small></td><td>${esc(e.department||"—")}</td><td>${esc(e.work_state||"—")}</td><td>${money(e.basic_salary)}</td><td><span class="status">${esc(e.status||"Active")}</span></td></tr>`).join("")}</tbody></table></div>`;
}
function employeesPage() {
  return `<div class="page-actions"><div><h3>Employee directory</h3><p class="muted">Create and maintain employee master records.</p></div><button class="btn primary" id="addEmployee">＋ Add employee</button></div>
  <section class="panel"><div class="toolbar"><input id="employeeSearch" placeholder="Search name, employee ID or department"><button class="btn outline" id="exportEmployees">Export CSV</button></div><div id="employeeRows">${employeeTable(state.employees)}</div></section>
  <dialog id="employeeDialog"><form id="employeeForm" class="dialog-form"><div class="panel-head"><div><h3>Add employee</h3><p class="muted">Employee master details</p></div><button type="button" class="icon-btn" id="closeDialog">✕</button></div>
    <div class="form-grid">
      <label>Employee ID *<input name="employee_code" required></label><label>Full name *<input name="full_name" required></label>
      <label>Email<input name="email" type="email"></label><label>Phone<input name="phone"></label>
      <label>Department<input name="department"></label><label>Designation<input name="designation"></label>
      <label>Date of joining<input name="date_of_joining" type="date"></label><label>Employment type<select name="employment_type"><option>Permanent</option><option>Contract</option><option>Intern</option><option>Consultant</option></select></label>
      <label>Work state<select name="work_state"><option value="">Select state</option>${["Karnataka","Maharashtra","Tamil Nadu","Telangana","Delhi","Other"].map(x=>`<option>${x}</option>`).join("")}</select></label>
      <label>Monthly basic salary (₹)<input name="basic_salary" type="number" min="0" step="0.01" value="0"></label>
    </div><div class="dialog-actions"><button type="button" class="btn ghost" id="cancelDialog">Cancel</button><button class="btn primary">Save employee</button></div>
  </form></dialog>`;
}
function genericPage(title, desc, cards) {
  return `<div class="page-actions"><div><h3>${title}</h3><p class="muted">${desc}</p></div></div>
  <div class="notice"><b>Configuration / implementation stage</b><p>This module is part of the Roottoo Payroll workspace. Complete the company-specific setup and validate applicable rules before using it for live payroll.</p></div>
  <div class="feature-grid">${cards.map(([icon,h,p])=>`<article class="panel feature"><span class="feature-icon">${icon}</span><h3>${h}</h3><p>${p}</p></article>`).join("")}</div>`;
}
function renderPage() {
  const pages = {
    dashboard: dashboardPage,
    employees: employeesPage,
    salary: ()=>genericPage("Salary components","Configure earnings, deductions and effective-dated salary templates.",[["₹","Earnings","Basic pay, HRA, special allowance, bonus and reimbursements."],["−","Deductions","Employee PF, ESI, professional tax, TDS and other deductions."],["＋","Employer contributions","Employer PF, ESI, gratuity and other employer costs."]]),
    attendance: ()=>genericPage("Attendance & leave","Bring approved attendance and leave inputs into payroll.",[["◷","Attendance register","Daily punches, shifts, holidays, late marks and regularisation."],["✦","Leave management","Leave balances, accruals, approvals and encashment."],["⌁","Overtime","Approved overtime hours and applicable policy."]]),
    payroll: ()=>genericPage("Payroll processing","Prepare a monthly payroll run with review and approval.",[["1","Review inputs","Attendance, unpaid leave, variable pay and employee changes."],["2","Calculate & validate","Gross-to-net calculation, exceptions and variance review."],["3","Approve & disburse","Maker-checker approval, bank file and reconciliation."]]),
    compliance: ()=>genericPage("Statutory configuration","Configure applicability for each establishment and effective period.",[["◎","EPF / EPS / EDLI","Eligibility, wage base, contributions and ECR-ready records."],["＋","ESI & Professional Tax","Coverage, eligibility and state-specific slabs."],["₹","Income-tax TDS","Tax declarations, proofs, projections and withholding."],["⚖","Labour compliance","Minimum wages, bonus, gratuity and state-specific LWF."]]),
    payslips: ()=>genericPage("Payslips","Payslips should be generated only from approved payroll runs.",[["▧","Employee payslips","Secure employee access to approved monthly payslips."],["⇩","Bulk download","Download approved payslips in PDF format."]]),
    reports: ()=>`<div class="page-actions"><div><h3>Reports & exports</h3><p class="muted">Download employee master data and prepare payroll reporting.</p></div></div><section class="panel"><h3>Employee master export</h3><p class="muted">Export employee records currently loaded from Supabase.</p><button class="btn primary" id="exportEmployees">Download CSV</button></section><div class="notice">Payroll registers, bank files and statutory reports become available after the payroll calculation and approval workflow is implemented and validated.</div>`,
    settings: ()=>`<div class="page-actions"><div><h3>Company settings</h3><p class="muted">Workspace details and access information.</p></div></div><section class="panel settings-list"><div><span>Company</span><b>${esc(state.company.name)}</b></div><div><span>Display name</span><b>${esc(state.company.display_name||"—")}</b></div><div><span>State</span><b>${esc(state.company.state||"—")}</b></div><div><span>Business email</span><b>${esc(state.company.business_email||"—")}</b></div><div><span>Your role</span><b>${esc(state.membership.role)}</b></div><div><span>Signed in as</span><b>${esc(state.session.user.email)}</b></div></section><div class="notice">Use Supabase Dashboard → Authentication and Database to manage project settings. Never place the service-role key in this browser application.</div>`
  };
  shell((pages[state.page] || dashboardPage)());
  document.querySelectorAll("[data-goto]").forEach(b=>b.onclick=()=>{state.page=b.dataset.goto;renderPage();});
  if (state.page==="employees") bindEmployeePage();
  const exp=document.querySelector("#exportEmployees"); if(exp) exp.onclick=exportEmployees;
}
function bindEmployeePage() {
  const dlg=document.querySelector("#employeeDialog");
  document.querySelector("#addEmployee").onclick=()=>dlg.showModal();
  ["closeDialog","cancelDialog"].forEach(id=>document.querySelector("#"+id).onclick=()=>dlg.close());
  document.querySelector("#employeeForm").onsubmit=async e=>{
    e.preventDefault(); const d=Object.fromEntries(new FormData(e.target));
    d.company_id=state.company.id; d.basic_salary=Number(d.basic_salary||0); d.status="Active";
    const {error}=await supabase.from("employees").insert(d);
    if(error) return toast(error.message);
    dlg.close(); e.target.reset(); await refreshEmployees(); renderPage(); toast("Employee saved to cloud.");
  };
  document.querySelector("#employeeSearch").oninput=e=>{
    const q=e.target.value.toLowerCase();
    const rows=state.employees.filter(x=>[x.full_name,x.employee_code,x.department,x.work_state].join(" ").toLowerCase().includes(q));
    document.querySelector("#employeeRows").innerHTML=employeeTable(rows);
  };
}
function exportEmployees() {
  const cols=["employee_code","full_name","email","phone","department","designation","date_of_joining","employment_type","work_state","basic_salary","status"];
  const csv=[cols.join(","),...state.employees.map(e=>cols.map(c=>`"${String(e[c]??"").replace(/"/g,'""')}"`).join(","))].join("\n");
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"})); a.download="roottoo-employee-master.csv"; a.click(); URL.revokeObjectURL(a.href);
}
async function refreshEmployees() {
  const {data,error}=await supabase.from("employees").select("*").eq("company_id",state.company.id).order("created_at",{ascending:false});
  if(error) throw error; state.employees=data||[];
}
async function boot() {
  if(!supabase) return renderSetup();
  const {data:{session}}=await supabase.auth.getSession();
  state.session=session;
  if(!session) return renderAuth();
  try {
    await loadWorkspace();
    if(!state.company) return renderCompanySetup();
    renderPage();
  } catch(e) {
    app.innerHTML=`<main class="auth-shell"><section class="auth-card"><h2>Workspace could not load</h2><p>${esc(e.message)}</p><button class="btn primary" onclick="location.reload()">Retry</button><button class="btn ghost" id="logoutError">Sign out</button></section></main>`;
    document.querySelector("#logoutError").onclick=()=>supabase.auth.signOut();
  }
}
if (supabase) supabase.auth.onAuthStateChange((_event, session)=>{ state.session=session; if(!session) renderAuth(); });
boot();
