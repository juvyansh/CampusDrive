# CampusDrive
### ABES Engineering College — Cloud Hackathon 2026

## 1. Project Overview

**Project Name:** CampusDrive  
**Name:** Juvyansh Tyagi  
**Roll Number:** 2500321540077  
**Problem Number:** 3  
**Section:** [CSE DS B]

**15-word summary:** A multi-tenant cloud file vault for campus teams with quotas, version history, and expiring sharing.

CampusDrive is a multi-tenant SaaS file vault for college clubs and departments. Each workspace has its own members, role-based access, storage quota, document versions, activity history, and expiring share links.

## 2. System Parameters and Configuration

| Parameter | Value |
|---|---|
| Storage quota | 15 MB per workspace |
| Share-link expiry | 10 minutes |
| Retained versions | 3 per document (current plus two previous) |
| Allowed file types | PDF, PNG, JPG, DOCX |
| Backend | Node.js, Express |
| Frontend | React, Vite |
| Database | MongoDB Atlas |
| Object storage | Supabase Storage |

Backend configuration is read from `backend/.env`. The frontend API base URL is read from `frontend/.env` as `VITE_API_URL`. Use the committed `.env.example` files as templates; never commit actual `.env` files or secret values.

Important backend variable names are `PORT`, `ROLL_NO`, `FRONTEND_URL`, `MONGODB_URI`, `JWT_SECRET`, `SUPABASE_URL`, and `SUPABASE_SECRET_KEY`.

## 3. Technical Architecture

![CampusDrive cloud architecture](docs/architecture.svg)

- **Frontend:** React application hosted on Vercel.
- **Backend:** Express REST API hosted on Render. Authentication and tenant middleware verify the user's workspace membership and role before tenant-scoped operations.
- **Database:** MongoDB Atlas stores users, workspaces, memberships, document metadata, versions, share-link metadata, and activity records.
- **Object storage:** Supabase Storage stores file objects. The application server does not use its local disk as persistent file storage.

CampusDrive follows the **Software as a Service (SaaS)** model. It is deployed using managed Platform as a Service (PaaS) offerings.

## 4. Proof of Zero Cost

The project is configured with the intention of using provider free tiers:

| Provider | Intended tier |
|---|---|
| Vercel | Hobby / Free |
| Render | Free |
| MongoDB Atlas | M0 Free |
| Supabase | Free |

This table describes the intended tiers, not proof of the current billing status. Before submission, attach screenshots of each provider's plan, billing, and usage pages. Confirm any card requirement and make sure no paid resource or usage has been enabled. Provider limits and terms can change.

## 5. Scaling to 800 Users

The likely constraints are backend compute, database connection/throughput limits, and object-storage bandwidth or quota. Potential scaling steps are:

1. Keep API instances stateless and add instances behind a load balancer when required.
2. Add and verify indexes for tenant-scoped document, membership, and activity queries.
3. Keep list endpoints paginated and avoid loading entire workspaces at once.
4. Continue using object storage and short-lived signed URLs rather than proxying file bytes through the API.
5. Monitor response times, database connections, storage, and bandwidth; increase service capacity only when measured demand requires it.

The project has not been load-tested for 800 concurrent users. The points above are a scaling plan, not a claim that this capacity has already been demonstrated.

## 6. Setup and API Documentation

### Local setup

Requirements: Node.js, npm, and a MongoDB Atlas database. A Supabase project and storage bucket are also required for file operations.

Clone the repository:

```bash
git clone https://github.com/juvyansh/CampusDrive.git
cd CampusDrive
```

#### Start the backend

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` and enter your own values:

```env
PORT=5050
ROLL_NO=your_roll_number
FRONTEND_URL=http://localhost:5173
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=replace_with_a_long_random_secret
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your_supabase_secret_key
```

Use the Supabase **Secret key** for the backend only. Do not put it in the frontend or commit it to GitHub.

Start the backend:

```bash
npm run dev
```

#### Start the frontend

Open a second terminal:

```bash
cd CampusDrive/frontend
npm install
cp .env.example .env
```

Set `VITE_API_URL` in `frontend/.env`:

```env
VITE_API_URL=http://localhost:5050
```

Start Vite:

```bash
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

### Authentication and tenant selection

Authenticated requests use:

```http
Authorization: Bearer <JWT>
X-Tenant-ID: <workspace-id>
```

The tenant header is required for workspace-scoped endpoints. The backend checks membership; changing the header to another workspace must not grant access.

### API overview

All endpoints below use the backend base URL. Authenticated workspace endpoints require the bearer token and `X-Tenant-ID`, unless noted.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Register a user |
| POST | `/api/auth/login` | Log in and receive a JWT |
| POST | `/api/tenants` | Create a workspace |
| GET | `/api/tenants` | List the signed-in user's workspaces |
| POST | `/api/tenants/join` | Join a workspace using an invite code |
| GET | `/api/tenants/:id/usage` | Get workspace storage usage |
| GET | `/api/tenants/members` | List current workspace members |
| DELETE | `/api/tenants/members/:userId` | Remove a member (owner only) |
| POST | `/api/tenants/invite-code/regenerate` | Regenerate invite code (owner only) |
| POST | `/api/files` | Upload a file (`multipart/form-data`) |
| GET | `/api/files` | List workspace files |
| GET | `/api/files/:id/download` | Get a signed download URL |
| POST | `/api/files/:id/share` | Create a 10-minute share link |
| DELETE | `/api/files/:id` | Delete a file |
| POST | `/api/versions/:id` | Upload a new document version |
| GET | `/api/versions/:id` | List document versions |
| POST | `/api/versions/:id/restore/:versionNumber` | Restore a previous version |
| GET | `/api/activity` | View workspace activity |
| GET | `/health` | Hackathon health-check response |
| GET | `/s/:token` | Public share-token endpoint (no login required) |

The public share endpoint returns a short-lived signed download URL while the share token is valid. An expired link returns HTTP `410`. The older `/api/share/:token` public route is also retained.

The health endpoint returns `roll_no`, `problem`, and `commit`.

## 7. Deployment, Demo, and Submission Links

- **Live frontend:** https://campus-drive-nu.vercel.app
- **Backend health check:** https://campusdrive-yvt4.onrender.com/health
- **GitHub repository:** https://github.com/juvyansh/CampusDrive
- **Demo video (2–3 minutes):** [ADD VIDEO URL]
- **Architecture diagram:** `docs/architecture.svg` (export to PNG or PDF if the submission portal requires those formats)
- **Test account:** [Evaluator test account credentials will be provided
through the official hackathon submission form.]
Before final submission, verify that the live frontend and backend are running the same final commit and test the complete upload, quota, sharing, version restore, activity, and tenant-isolation flows.

## 8. AI Tools Declaration

ChatGPT was used as an AI assistance tool for planning, code explanations, debugging support, documentation drafting, and test guidance. The project team is responsible for reviewing, testing, understanding, and submitting the final implementation.
