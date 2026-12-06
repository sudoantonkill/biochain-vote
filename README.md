
### Local ledger model

Each ballot becomes a linked block:

```text
Block = SHA-256(index + timestamp + previousHash + nonce + ballot payload)
```

The ballot block hash is a Merkle leaf. The resulting root is the compact cryptographic commitment to the election’s verified vote set.

## Screens built for an election demo

| Screen | Purpose |
| --- | --- |
| **Home** | Landing dashboard and accessible navigation. |
| **Identity** | Voter credential, blockchain status, identity QR, and separate booth voting-pass QR. |
| **Vote** | Eligibility-aware ballot casting with biometric/password workflow hooks. |
| **Verify** | Transaction-hash and Merkle-root verification with recent receipt access. |
| **Explorer** | List and visual hash-chain representations, filtered by election and booth. |
| **Audit** | Premium six-panel election analytics, standings, integrity, and publishing controls. |
| **Admin** | Elections, candidates, booths, voter mappings, CSV import, and QR distribution. |

## Quick start

### Prerequisites

- Node.js 18+ (Node.js 20+ recommended)
- npm 9+
- Optional: a Supabase project and CLI for remote publishing/migrations

### Run locally

```bash
git clone https://github.com/sudoantonkill/biochain-vote.git
cd biochain-vote
npm install
npm run dev
```

Open the local address Vite prints in the terminal.

### Production check

```bash
npm run build
npm test
```

## Optional Supabase connection

Create a local `.env` file. Never commit this file.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_KEY=YOUR_ANON_KEY
```

Apply the repository migrations to a linked Supabase project:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

The migrations cover votes’ block-hash storage, idempotent publishing, and published result metadata. For a real deployment, configure Supabase Auth and restrictive row-level-security policies before opening the project to real voters.

## Suggested live demo flow

1. Sign in as a voter and open **Identity**.
2. Show the separate identity credential QR and booth pass QR.
3. Open **Vote** and point out that only assigned elections are displayed.
4. Cast a ballot and retain its transaction hash/receipt.
5. Open **Verify** and demonstrate a successful Merkle inclusion proof.
6. Open **Explorer** to show the linked block and previous-hash relationship.
7. Open **Audit** to show candidate results, velocity, turnout, booth distribution, and the integrity card.
8. As an administrator, publish the completed election result metadata to Supabase.

## Project structure

```text
src/
├── components/        # Reusable UI, layout, QR component, admin tools
├── pages/             # Voter, admin, audit, explorer, verification screens
├── services/          # Blockchain, Merkle, data, biometric, API services
├── store/             # Zustand application state
├── utils/             # QR generation and other utilities
└── lib/               # Supabase client integration

supabase/
└── migrations/        # Database schema and publishing migrations
```

## Technology stack

- **Frontend:** React 18, TypeScript, Vite
- **Design system:** Tailwind CSS, shadcn/ui, Lucide, Framer Motion
- **Visual analytics:** Recharts
- **Local persistence:** IndexedDB
- **Cryptography:** SHA-256 block hashing and Merkle proofs via Web Crypto
- **Remote publish target:** Supabase/PostgreSQL
- **QR encoding:** standards-compliant QR generation with `qrcode`

## Important prototype boundaries

BioChain Vote is an educational/demo application, not a certified production voting system. A binding real-world election would require, at minimum:

- independent security review and formal threat modelling;
- audited voter authentication and identity-proofing;
- hardware-backed key management and a durable distributed ledger design;
- end-to-end-verifiable voting protocol design that preserves ballot secrecy;
- strict server-side authorization, Supabase Auth, and tested RLS policies;
- accessibility review, load testing, incident response, and legal/regulatory approval.

The local blockchain and Merkle functions are intentionally excellent for demonstrating integrity and audit flows, but browser-local storage is device-specific and must not be treated as a replacement for an independently operated public-election ledger.

---

<div align="center">

Built to make election integrity visible—not just claimed.
**BioChain Vote · Secure. Transparent. Verifiable.**

</div>
