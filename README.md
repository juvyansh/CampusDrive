# CampusDrive
### ABES Engineering College — Cloud Hackathon 2026

## 1. Project Overview

**Project Name:** CampusDrive  
**Name:** Juvyansh Tyagi  
**Roll Number:** 2500321540077  
**Problem Number:** 3  
**Section:** [ADD YOUR SECTION]

**Summary (15 words):**  
A multi-tenant cloud file vault for campus teams with quotas, version history, and expiring sharing.

CampusDrive is a multi-tenant SaaS file management platform for college clubs and departments. Each workspace has its own members, access permissions, storage quota, document versions, activity history, and expiring sharing links.

## 2. System Parameters and Configuration

| Parameter | Value |
|---|---|
| Tenant storage quota | 15 MB |
| Share-link expiration | 10 minutes |
| Maximum retained versions | 3 (current plus two previous) |
| Allowed formats | PDF, PNG, JPG, DOCX |
| Backend | Node.js and Express |
| Frontend | React and Vite |
| Database | MongoDB Atlas |
| Object storage | Supabase Storage |

Configuration files:

- `backend/src/config/config.js`
- `backend/.env`
- `frontend/.env`

Environment variable templates:

- `backend/.env.example`
- `frontend/.env.example`

## 3. Technical Architecture

![CampusDrive Cloud Architecture](docs/architecture.svg)

### Components

| Component | Technology | Hosting |
|---|---|---|
| Frontend | React, Vite | Vercel |
| Backend REST API | Node.js, Express | Render |
| Database | MongoDB | MongoDB Atlas |
| Object storage | Supabase Storage | Supabase |

The browser communicates with the backend through authenticated REST APIs. The backend verifies tenant membership and permissions before accessing workspace records. File objects are stored in Supabase Storage, not on the application server's local disk.

### Service Model

CampusDrive is a **Software as a Service (SaaS)** application. Users access shared application functionality through the browser without managing infrastructure.

The application is deployed using Platform as a Service (PaaS) offerings, including Render and Vercel, while MongoDB Atlas and Supabase provide managed database and storage services.

## 4. Proof of Zero Cost

The deployment is intended to use these free-tier services:

| Provider | Intended plan |
|---|---|
| Vercel | Free / Hobby |
| Render | Free |
| MongoDB Atlas | M0 Free |
| Supabase | Free |

No paid scaling or pay-as-you-go services have been intentionally selected.

**Before submission:** Attach screenshots from each provider's billing and usage pages confirming the actual plan, payment requirements, and absence of paid usage. Do not claim that no payment card is required unless verified in the provider account.

Free-tier limits and policies may change.

## 5. Scaling to 800 Users

The first constraints are likely to be backend compute capacity and MongoDB connection, throughput, or storage limits.

The application can scale through:

1. Stateless horizontal scaling of backend instances.
2. Database indexes and optimized tenant-scoped queries.
3. Pagination for document, member, and activity listings.
4. Direct object-storage delivery through short-lived signed URLs.
5. Load balancing and CDN delivery for frontend assets.
6. Monitoring and upgrading infrastructure only when free-tier capacity becomes insufficient.

The application server does not rely on persistent local disk for document storage.

## 6. Setup and API Documentation

### Local setup

Requirements: Node.js, npm, and a MongoDB Atlas connection.

Clone the repository:

```bash
git clone https://github.com/juvyansh/CampusDrive.git
cd CampusDrive


