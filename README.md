# ICT Asset & Patch Tracker

A web-based ICT management application for recording IT assets, tracking software patch statuses, monitoring backup records, and managing maintenance activities.

**Repository:** [GitHub – ICT Asset & Patch Tracker](https://github.com/Diano3986/ICT-Asset-Patch-Tracker)

## Features

### Dashboard
- Overview of registered ICT assets.
- Active asset statistics.
- Pending patch statistics.
- Failed backup statistics.

### Asset Inventory
- Register, view, edit, and delete ICT assets.
- Track asset tags, hostnames, device types, departments, locations, and statuses.
- Search and filter asset records.
- Input validation and duplicate record checks.

### Patch Management
- Register software patches.
- Assign patches to individual assets.
- Track patch installation statuses, including pending, installed, and failed.
- Record patch-related dates and information.

### Backup Monitoring
- Record successful and failed backup attempts.
- Monitor assets with overdue backups.
- View backup history and statistics.
- Apply a seven-day backup monitoring interval.

### Maintenance Management
- Create and manage maintenance records.
- Record maintenance dates, descriptions, technicians, and statuses.
- Track completed, in-progress, and pending maintenance activities.

### Authentication and Security
- Administrator login.
- Password hashing using bcrypt.
- Session-based authentication.
- CSRF protection for state-changing requests.
- Login rate limiting.
- Protected management API endpoints.

## Technology Stack

| Category | Technologies |
|---|---|
| Backend | Node.js, Express.js |
| Frontend | HTML5, CSS3, JavaScript |
| Database | SQLite |
| Authentication | Express Session, bcryptjs |
| Security | CSRF protection, express-rate-limit |
| Version Control | Git, GitHub |

## Requirements

- Node.js 24 or later recommended.
- npm.
- Git (optional, for cloning the repository).

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/Diano3986/ICT-Asset-Patch-Tracker.git
cd ICT-Asset-Patch-Tracker
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root.

Add:

```env
SESSION_SECRET=replace_with_a_secure_random_secret
NODE_ENV=development
PORT=3000
```

Generate a secure session secret using:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Copy the generated value into your `.env` file. Never commit this file or share its contents.

### 4. Initialise the database

Start the application once to initialise the database schema:

```bash
npm start
```

Stop the application after the database has been created if you need to create the administrator account first.

### 5. Create an administrator account

In a separate terminal, run:

```bash
node database/create-admin.js
```

Follow the terminal prompts to create your administrator username and password.

### 6. Start the application

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

Log in using your administrator credentials.

## Demo Data

The database seed script can populate an empty database with demonstration records.

Run it only when setting up a fresh database:

```bash
npm run seed
```

The demonstration records are fictional and are intended for testing and evaluation.

**Warning:** Do not run the seed script against an existing database containing records you want to preserve.

## API Overview

The application provides REST API endpoints for:

- `/api/auth` – Authentication and session management.
- `/api/dashboard` – Dashboard statistics.
- `/api/assets` – Asset inventory operations.
- `/api/patches` – Patch management.
- `/api/asset-patches` – Patch assignments.
- `/api/backups` – Backup monitoring records.
- `/api/maintenance` – Maintenance records.

Management endpoints require authentication.

## Important Limitations

This application is an ICT asset and status-tracking system. It does not currently:

- Automatically discover devices on a network.
- Deploy or install software patches.
- Execute backups or connect to backup software.
- Automatically monitor live infrastructure.

Patch and backup statuses are recorded and managed through the application.

The current Express session MemoryStore configuration is intended for local development. A persistent session store, HTTPS, and additional deployment hardening are required before production use.

## Project Purpose

This project was developed to demonstrate practical skills in web application development, database management, REST API design, ICT asset administration, system monitoring concepts, and application security.

It is suitable as a demonstration project for IT Support, System Administration, and Junior Software Development opportunities.

## Author

**Diano Tsowaseb**

GitHub: [Diano3986](https://github.com/Diano3986)