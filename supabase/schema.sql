-- Roottoo Payroll Cloud: initial multi-company schema.
-- Run in Supabase SQL Editor using a project owner account.
-- Never expose the service_role key in the frontend.

create extension if not exists pgcrypto;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  display_name text,
  state text,
  business_email text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'HR' check (role in ('Owner','Admin','HR','Payroll Maker','Payroll Checker','Finance','Auditor','Employee')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(company_id,user_id)
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_code text not null,
  full_name text not null,
  email text,
  phone text,
  department text,
  designation text,
  date_of_joining date,
  employment_type text default 'Permanent',
  work_state text,
  basic_salary numeric(12,2) not null default 0 check (basic_salary >= 0),
  status text not null default 'Active' check (status in ('Active','Inactive','On Leave','Separated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id,employee_code)
);

create table if not exists public.salary_structures (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid references public.employees(id) on delete cascade,
  name text not null,
  effective_from date not null,
  components jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('Present','Absent','Half Day','Paid Leave','Unpaid Leave','Holiday','Weekly Off')),
  hours_worked numeric(5,2),
  source text default 'Manual',
  created_at timestamptz not null default now(),
  unique(employee_id,attendance_date)
);

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  leave_type text not null,
  start_date date not null,
  end_date date not null,
  days numeric(5,2) not null check (days > 0),
  reason text,
  status text not null default 'Pending' check (status in ('Pending','Approved','Rejected')),
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  period_month date not null,
  status text not null default 'Draft' check (status in ('Draft','Calculated','Under Review','Approved','Paid','Cancelled')),
  total_gross numeric(14,2) default 0,
  total_deductions numeric(14,2) default 0,
  total_net numeric(14,2) default 0,
  created_by uuid references auth.users(id),
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique(company_id,period_month)
);

create table if not exists public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  payroll_run_id uuid not null references public.payroll_runs(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  earnings jsonb not null default '{}'::jsonb,
  deductions jsonb not null default '{}'::jsonb,
  gross_pay numeric(12,2) not null default 0,
  total_deductions numeric(12,2) not null default 0,
  net_pay numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  unique(payroll_run_id,employee_id)
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  actor_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.is_company_member(p_company_id uuid)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = p_company_id and m.user_id = auth.uid() and m.is_active = true
  );
$$;

create or replace function public.has_company_role(p_company_id uuid, p_roles text[])
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = p_company_id and m.user_id = auth.uid()
      and m.is_active = true and m.role = any(p_roles)
  );
$$;

create or replace function public.create_company_workspace(
  p_name text, p_display_name text default null, p_state text default null, p_email text default null
)
returns uuid language plpgsql security definer
set search_path = public
as $$
declare new_company_id uuid;
begin
  if auth.uid() is null then raise exception 'You must be signed in'; end if;
  if length(trim(coalesce(p_name,''))) < 2 then raise exception 'Company name is required'; end if;
  if exists(select 1 from public.company_members where user_id=auth.uid() and is_active=true) then
    raise exception 'Your account already has a company workspace';
  end if;
  insert into public.companies(name,display_name,state,business_email,created_by)
  values(trim(p_name),nullif(trim(p_display_name),''),p_state,nullif(trim(p_email),''),auth.uid())
  returning id into new_company_id;
  insert into public.company_members(company_id,user_id,role)
  values(new_company_id,auth.uid(),'Owner');
  return new_company_id;
end;
$$;

alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.employees enable row level security;
alter table public.salary_structures enable row level security;
alter table public.attendance_records enable row level security;
alter table public.leave_requests enable row level security;
alter table public.payroll_runs enable row level security;
alter table public.payroll_items enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "members read companies" on public.companies;
create policy "members read companies" on public.companies for select to authenticated
using (public.is_company_member(id));

drop policy if exists "members read membership" on public.company_members;
create policy "members read membership" on public.company_members for select to authenticated
using (user_id = auth.uid() or public.is_company_member(company_id));

drop policy if exists "members read employees" on public.employees;
create policy "members read employees" on public.employees for select to authenticated
using (public.is_company_member(company_id));

drop policy if exists "authorized roles insert employees" on public.employees;
create policy "authorized roles insert employees" on public.employees for insert to authenticated
with check (public.has_company_role(company_id, array['Owner','Admin','HR','Payroll Maker']));

drop policy if exists "authorized roles update employees" on public.employees;
create policy "authorized roles update employees" on public.employees for update to authenticated
using (public.has_company_role(company_id, array['Owner','Admin','HR','Payroll Maker']))
with check (public.has_company_role(company_id, array['Owner','Admin','HR','Payroll Maker']));

drop policy if exists "authorized roles delete employees" on public.employees;
create policy "authorized roles delete employees" on public.employees for delete to authenticated
using (public.has_company_role(company_id, array['Owner','Admin']));

-- Tenant isolation and role-based write access for supporting tables.
-- All active company members can read operational data; only authorized roles can write.
do $$
declare t text;
begin
  foreach t in array array['salary_structures','attendance_records','leave_requests','payroll_runs','payroll_items'] loop
    execute format('drop policy if exists %I on public.%I', t||'_member_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_company_member(company_id))', t||'_member_select', t);
    execute format('drop policy if exists %I on public.%I', t||'_authorized_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_company_role(company_id, array[''Owner'',''Admin'',''HR'',''Payroll Maker'',''Payroll Checker'',''Finance'']))', t||'_authorized_insert', t);
    execute format('drop policy if exists %I on public.%I', t||'_authorized_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.has_company_role(company_id, array[''Owner'',''Admin'',''HR'',''Payroll Maker'',''Payroll Checker'',''Finance''])) with check (public.has_company_role(company_id, array[''Owner'',''Admin'',''HR'',''Payroll Maker'',''Payroll Checker'',''Finance'']))', t||'_authorized_update', t);
    execute format('drop policy if exists %I on public.%I', t||'_authorized_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_company_role(company_id, array[''Owner'',''Admin'']))', t||'_authorized_delete', t);
  end loop;
end $$;

drop policy if exists audit_logs_member_select on public.audit_logs;
create policy audit_logs_member_select on public.audit_logs for select to authenticated
using (public.has_company_role(company_id, array['Owner','Admin','Auditor']));
drop policy if exists audit_logs_owner_insert on public.audit_logs;
create policy audit_logs_owner_insert on public.audit_logs for insert to authenticated
with check (public.has_company_role(company_id, array['Owner','Admin']));

grant execute on function public.create_company_workspace(text,text,text,text) to authenticated;
grant execute on function public.is_company_member(uuid) to authenticated;
grant execute on function public.has_company_role(uuid,text[]) to authenticated;

create index if not exists employees_company_idx on public.employees(company_id);
create index if not exists attendance_company_date_idx on public.attendance_records(company_id,attendance_date);
create index if not exists payroll_runs_company_period_idx on public.payroll_runs(company_id,period_month);
