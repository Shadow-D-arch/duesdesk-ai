# DuesDesk AI

**From scattered documents to structured payment recovery.**

DuesDesk AI is an AI-powered payment recovery assistant for small businesses in India. It is designed to help MSMEs turn scattered invoices, purchase orders, and delivery receipts into structured, evidence-backed recovery workflows.

> **Current status:** Phase 1, Step 1 — Foundation Setup only.
> Document uploads, PDF/OCR parsing, NVIDIA Nemotron extraction, Olostep, reconciliation, case management, notifications, and database persistence are intentionally deferred to later phases.

## Project Structure

```text
DUESDESK/
├── client/                  # React + Vite frontend (JavaScript / JSX)
│   ├── src/
│   │   ├── components/      # Modular UI sections and SVG icons
│   │   ├── services/        # API client helpers (/api/health)
│   │   ├── styles/          # Design tokens, base resets, and layout CSS
│   │   ├── App.jsx          # Root component managing health check state
│   │   └── main.jsx         # React entry point
│   ├── index.html
│   ├── package.json
│   └── vite.config.js       # Proxies /api requests to http://localhost:5000
├── server/                  # Node.js + Express backend
│   ├── src/
│   │   ├── config/          # Environment loading via dotenv
│   │   ├── middleware/      # 404 and global error handlers
│   │   ├── routes/          # GET /api/health endpoint
│   │   ├── app.js           # Express app configuration + CORS
│   │   └── server.js        # HTTP server entry point (port 5000)
│   ├── .env.example         # Safe environment template
│   └── package.json
├── .gitignore
├── PRODUCT.md               # Product context for Impeccable design system
└── README.md
```

## Prerequisites (Windows 11)

- **Node.js** (LTS or current) and **npm**
- **PowerShell** (note: in PowerShell, using `npm.cmd` avoids execution-policy errors on `npm.ps1`)

## Setup & Running Locally

### 1. Optional: Create backend `.env`

The backend defaults to port `5000` and frontend origin `http://localhost:5173`, so it works out of the box. If you want to customize those values later:

```powershell
Copy-Item .\server\.env.example .\server\.env
```

### 2. Start the Backend (Terminal 1)

```powershell
cd C:\Users\killc\OneDrive\Desktop\Hackathon\DUESDESK\server
npm.cmd install
npm.cmd run dev
```

Verify the health endpoint directly at `http://localhost:5000/api/health`:

```json
{
  "status": "ok",
  "application": "DuesDesk"
}
```

### 3. Start the Frontend (Terminal 2)

```powershell
cd C:\Users\killc\OneDrive\Desktop\Hackathon\DUESDESK\client
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:5173` in your browser. The React app calls `/api/health`, which Vite forwards to `http://localhost:5000/api/health`, and displays **Connected** alongside the JSON payload (or **Disconnected** with recovery instructions if the backend is stopped).
