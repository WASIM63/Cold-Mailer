# Cold Mailer — Multi-Tenant SaaS Setup & Deployment Guide

## Project Location
`c:\Users\wamal\Desktop\job_apply_automation\webapp\`

---

## 1. Single-Tenant vs Multi-Tenant SaaS

| Feature | Single-Tenant (Original) | Multi-Tenant SaaS (Now) |
|---|---|---|
| **What is it called?** | Personal Internal Tool / Single-User App | **Multi-Tenant SaaS (Software as a Service)** |
| **User Accounts** | None (public access) | Built-in Supabase Auth (Sign Up / Sign In) |
| **SMTP Credentials** | Shared globally (overwritten by any visitor) | **Isolated per user account** in `user_configs` |
| **Email Logs & History** | Shared globally | **Isolated per user account** in `email_logs` |
| **Duplicates Check** | Global `hr_email` check | Scoped: User A and User B can email the same company independently |
| **Custom Templates** | Lost on refresh | **Saved to user's account in DB** |

---

## 2. Supabase Free Tier Limits

Supabase offers one of the most generous free tiers available:

| Resource | Free Tier Quota | What It Means For Your SaaS |
|---|---|---|
| **Authentication (Auth)** | **50,000 Monthly Active Users (MAU)** | You can have up to 50,000 active users signing in every month for **$0/month**. |
| **PostgreSQL Database** | **500 MB Storage** | 500 MB holds **hundreds of thousands** of user configs and email logs. |
| **Active Projects** | **2 free projects** | Free projects pause after 7 days of inactivity; can be unpaused in 1 click. |
| **File Storage** | **1 GB free** | For resume PDFs or avatar uploads. |
| **Bandwidth (Egress)** | **5 GB / month** | More than enough for API calls and email logs. |
| **Cost** | **$0.00 / month** | No credit card required to start. |

---

## 3. Environment Variables Configuration

Create/update `webapp/.env.local`:

```env
# 1. PostgreSQL Database URI (Supabase: Project Settings > Database > Connection String URI)
DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.oryybqivwezgmgchtbgg.supabase.co:5432/postgres

# 2. Supabase Auth (Supabase: Project Settings > API)
NEXT_PUBLIC_SUPABASE_URL=https://oryybqivwezgmgchtbgg.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=[YOUR-SUPABASE-ANON-PUBLIC-KEY]
```

> [!TIP]
> **Where to find the Anon Key**:
> In your Supabase Dashboard → click the gear icon (**Project Settings**) → click **API** → copy the `anon` `public` key.

---

## 4. How the Multi-User System Works

1. **Sign Up / Sign In**:
   - Any user clicks **"Sign In / Sign Up"** in the top navigation.
   - Enter email & password (minimum 6 characters).
   - If email confirmation is enabled in your Supabase project, they confirm their email; otherwise, they are logged in immediately.

2. **Isolated Database Tables**:
   - `user_configs (user_id, key, value, updated_at)`: Stores the user's Gmail address, Google App Password, display name, daily limit, and saved email templates.
   - `email_logs (id, user_id, hr_email, company_name, status, error_msg, sent_at, session_id)`: Stores live send status and history scoped strictly to `user_id`.

3. **Backend JWT Security**:
   - Each API call (`/api/config`, `/api/send-emails`, `/api/analytics`, `/api/reset-sent`) transmits the user's JWT token via `Authorization: Bearer <token>`.
   - The server validates the token with Supabase and extracts `user.id`.

4. **Graceful Guest / Local Fallback**:
   - If Supabase Auth keys are not yet configured in `.env.local`, the application seamlessly falls back to local guest mode so development and testing are never blocked.

---

## 5. Running Locally & Deployment

### Local Dev
```powershell
cd c:\Users\wamal\Desktop\job_apply_automation\webapp
npm run dev
```
Open [http://localhost:3000](http://localhost:3000)

### Production Build Verification
```powershell
npm run build
```
*(Verified: builds with zero errors)*

### Vercel Deployment
1. Install Vercel CLI: `npm install -g vercel`
2. Run `vercel --prod` inside `webapp/`
3. Add the 3 environment variables in the Vercel Dashboard:
   - `DATABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
