# Roottoo Payroll Cloud

A Netlify-deployable Vite application using Supabase Auth and Postgres.

## Included in this starter

- Supabase email/password authentication
- First-time company workspace creation
- Company membership and role record (creator becomes Owner)
- Tenant-scoped employee master CRUD (create/list/search)
- Employee master CSV export
- Database tables for salary structures, attendance, leave, payroll runs/items and audit logs
- Row Level Security policies for company isolation
- Responsive desktop, tablet and mobile layout

## Important implementation boundary

This is a cloud-connected payroll foundation, not a legally validated payroll calculator. Salary structures, attendance/leave, payroll computation, statutory calculations, payslip PDFs, employee self-service and invitation workflows are database foundations or planned modules in this starter. Do not process live salary payments or file statutory returns from it until the calculation engine, applicable state/establishment rules, approval controls and testing have been completed and reviewed by a qualified payroll professional.

## 1. Requirements

Install Node.js LTS (includes npm) on Windows. Verify in PowerShell:

```powershell
node -v
npm -v
```

## 2. Configure Supabase

1. Open your Supabase project.
2. Open **SQL Editor**.
3. Open `supabase/schema.sql` from this ZIP, copy all SQL and run it.
4. In **Authentication → Providers**, enable Email.
5. For initial testing, you may turn off email confirmation in Authentication settings. Re-enable it before production if appropriate.
6. In **Project Settings → API**, copy the Project URL and anon/publishable key. Never use the `service_role` key in the browser.

## 3. Configure the app

1. Extract the ZIP.
2. Open the extracted `roottoo-payroll-cloud` folder in VS Code.
3. Copy `.env.example` and rename the copy to `.env`.
4. Set your Supabase values:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_OR_PUBLISHABLE_KEY
```

5. Save the file. Do not commit `.env` to Git.

## 4. Run locally

Open the VS Code terminal in the project folder:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

Create an account, sign in, create your company workspace, then add a test employee. Confirm the employee appears after refresh and test CSV export.

## 5. Deploy to Netlify

### Git-based deployment (recommended)

1. Create a private GitHub repository and upload the project files, excluding `.env` and `node_modules`.
2. In Netlify choose **Add new site → Import an existing project**.
3. Select the repository.
4. Build command: `npm run build`
5. Publish directory: `dist`
6. In Netlify **Site configuration → Environment variables**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
7. Deploy the site.

If environment variables are changed after deployment, trigger a new deploy.

### Netlify CLI alternative

```powershell
npm install
npm run build
```

Deploy the `dist` folder using Netlify Drop or the Netlify CLI. Configure the same environment variables for production builds.

## 6. First test checklist

- Sign up with an email you control.
- Confirm the account if email confirmation is enabled.
- Sign in.
- Create a test company workspace.
- Add a test employee with dummy data only.
- Refresh the browser and confirm the employee remains.
- Export the employee CSV.
- Sign out and sign back in.
- Confirm a second unrelated user cannot read the first company's employees.

## 7. Security and production checklist

- Keep RLS enabled on every tenant table.
- Never expose the service-role key.
- Configure SMTP/email confirmation and password recovery.
- Add invitation flow and membership administration before adding HR users.
- Review policies for every new table and storage bucket.
- Add audit events for changes to salary, payroll and employee data.
- Use least-privilege roles; the current starter intentionally limits employee writes to Owner/Admin/HR/Payroll Maker.
- Back up the Supabase database and define retention policies.
- Use test employee data until security review is complete.

## Supplied project

The project URL supplied for this build is `https://fslmbddzgihzydiwdgpe.supabase.co`. The ZIP contains `.env.example`; add the anon/publishable key locally and in Netlify environment settings. The key is not hard-coded into source files.
