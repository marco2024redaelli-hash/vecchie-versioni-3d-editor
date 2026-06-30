# GLB 3D Editor v6 — DECA 3D Viewer

Editor 3D professionale per file GLB/GLTF con intelligenza artificiale integrata, sviluppato per **DECA S.r.l.**

Permette di visualizzare, assemblare e gestire modelli 3D di alimentatori vibranti, nastri trasportatori, tramogge, cappe afoniche e componenti industriali per l'automazione, **oltre a generare nuovi modelli 3D parametrici da testo o da immagine**.

Dalla **v6** il cervello di DecAI passa al **cloud**: il Q&A non gira più su un modello locale 8B ma su **GLM-5.2** (Zhipu/Z.ai), e la vision su **GLM-4.6V**, entrambi instradati attraverso un proxy del `deca-glb-server` che protegge la chiave API.

**Live:** [glb-3d-editor.web.app](https://glb-3d-editor.web.app)

## Novità v6

- ☁️ **DecAI su cloud** — il Q&A sul catalogo passa da Llama 3 8B locale a **GLM-5.2** via API Zhipu/Z.ai. Più ragionamento, function-calling affidabile per le azioni 3D, comprensione di richieste ambigue
- 👁️ **Vision con GLM-4.6V** — descrizione immagini e ricostruzione foto→3D affidata al modello vision frontier di Zhipu, unificando testo e vision sullo stesso provider
- 🛡️ **Proxy chiave protetta** — nuovo modulo `glm_proxy.py` nel `deca-glb-server`: il browser non vede mai `ZHIPU_API_KEY`, chiama solo `/glm/chat` e `/glm/vision` con l'header `X-API-Key` del server
- 🔁 **RAG preservato** — l'indice keyword client-side sul catalogo DECA resta invariato: cambia solo il motore di inferenza (`decai_glm.js`)
- 🎨 **Front-end v6 stile Linear** — nuova home `index_v6.html` e layer di reskin `v6_theme.css` per l'editor, con identità DECA (rosso `#c41e3a`, blu `#004a99`, bianco)
- ⚠️ **Privacy: principio v5 superato** — vedi sezione [Privacy e dati](#privacy-e-dati-v6)

### File aggiunti in v6

| File | Ruolo |
|------|-------|
| `glm_proxy.py` | Proxy FastAPI verso GLM (testo + vision). Da includere nel `deca-glb-server` |
| `public/decai_glm.js` | Client DecAI cloud: RAG + chiamate al proxy, streaming SSE, vision |
| `public/index_v6.html` | Nuova home in stile Linear.app con colori DECA |
| `public/v6_theme.css` | Layer di reskin per `glb_editor.html` e altre pagine |

## Privacy e dati (v6)

La v5 dichiarava come punto di forza: *«Nessuna dipendenza cloud per il Q&A: dati aziendali mai esposti a servizi esterni»*. **La v6 supera consapevolmente questo principio** in cambio della qualità dei modelli frontier:

- I prompt — e quindi i **frammenti di catalogo** recuperati dal RAG — vengono inviati ai server **Zhipu/Z.ai**. Valutare la sensibilità dei dati prima dell'uso in produzione.
- La chiave `ZHIPU_API_KEY` resta **solo lato server** (`.env` del `deca-glb-server`): il browser non la vede mai e si autentica al proxy con `X-API-Key`.
- Il **selettore di backend resta disponibile**: per i dati riservati si può continuare a usare il modello locale (Ollama/LM Studio) e riservare GLM alle richieste complesse (modalità ibrida).

## Novità v5 (storico)

- 🧱 **Generazione 3D da testo** — scrivi `genera [qualsiasi cosa]` e Qwen3-Coder 30B genera uno script Blender che costruisce il modello parametrico
- 📷 **Generazione 3D da immagine** — allega una foto con l'icona 📎, poi `genera` → pipeline vision (Qwen3-VL / Moondream) + code-gen + export GLB
- 🧠 **Vision Q&A** — stessa icona, chiedi *"cosa vedi?"* senza `genera` e DecAI risponde sull'immagine
- ⚡ **Dispatch automatico del modello vision** — immagini semplici → Moondream (3-5s), complesse → Qwen3-VL 8B (15-30s)
- 🔐 **Autenticazione API** via header `X-API-Key` per esporre il GLB server pubblicamente (Cloudflare Tunnel)
- 💾 **Cloudflare R2** per distribuire i GLB generati via URL pubblico HTTPS

Il backend di generazione è un servizio FastAPI separato: **[deca-glb-server](https://github.com/marco2024redaelli-hash/deca-glb-server)**.

---

## Autenticazione

Accesso opzionale per salvare progetti su Firestore e ricevere contenuti personalizzati. Pulsante **"Accedi / Registrati"** nell'header della home apre un modal con due metodi:

- **Google Sign-In** (popup Firebase)
- **Link email passwordless** (Firebase `sendSignInLinkToEmail`)

L'utente con email `marco2024redaelli@gmail.com` è riconosciuto come admin e vede in home una card "Analytics" (nascosta a tutti gli altri). Stesso controllo a livello UI sulla dashboard (`analytics_dashboard.html`) e a livello di regole Firestore (`isAdmin()`).

## DecAI — Assistente AI aziendale

Il cuore del progetto è **DecAI**. Dalla **v6** il Q&A sul catalogo gira su **GLM-5.2** (Zhipu/Z.ai) tramite il proxy `glm_proxy.py` del `deca-glb-server` (`decai_glm.js` lato browser). Il fine-tuning locale Llama 3 8B (Unsloth + QLoRA sui dati tecnici DECA) resta disponibile come **backend alternativo** per la modalità offline/privata.

- **Inferenza cloud (v6)**: GLM-5.2 per il Q&A, GLM-4.6V per la vision, via API Zhipu/Z.ai
- **Chiave protetta**: `ZHIPU_API_KEY` solo nel `.env` del server; il browser usa `X-API-Key`
- **RAG client-side** sul catalogo DECA: retrieval keyword + contesto iniettato nel prompt (nessun re-training al variare del catalogo)
- **System prompt specializzato**: risponde in italiano e produce azioni JSON per controllare la scena 3D (spostare, ruotare, colorare, caricare modelli)
- **Backend configurabile**: proxy GLM cloud (default v6), oppure LM Studio / Ollama locale per dati riservati (vedi [Privacy e dati](#privacy-e-dati-v6))

Dalla **v5** il widget DecAI integra anche una **pipeline di generazione 3D** separata (vedi sezione [Architettura di Generazione 3D](#architettura-di-generazione-3d-v5)) che usa modelli diversi: Qwen3-Coder 30B per codice Blender, Qwen3-VL 8B e Moondream per vision. DecAI (Llama 3 fine-tuned) resta dedicato al Q&A sul catalogo — non è tarato per code generation.

## Funzionalità principali

- Caricamento GLB/GLTF via file picker o drag & drop
- Esportazione multi-formato: GLB, GLTF, OBJ, STL
- Trasformazioni: sposta (W), ruota (E), scala (R) con snap configurabile
- Undo/Redo (Ctrl+Z / Ctrl+Y)
- Misura distanza 2 punti (M)
- Accoppiamento superfici (mate a 2 fasi: sorgente + destinazione)
- Duplicazione e specchiatura oggetti (X, Y, Z)
- Materiali PBR: colore, emissivo, metallicità, rugosità, opacità, wireframe
- Bordi stile SolidWorks con angolo configurabile
- Visualizzatore PDF integrato (disegni tecnici)
- Visualizzatore XLS integrato (distinte base, via SheetJS)
- Autenticazione Google / email (Firebase Auth)
- **Richiesta preventivo**: flusso end-to-end dall'editor alla mail commerciale DECA
- **Viewer 3D condivisibile** (`viewer.html`) via link pubblico, con preview Open Graph
- **Analytics dashboard** custom per visite, visitatori, richieste preventivo, sessioni e feedback — accesso riservato all'email admin (Google Sign-In + regole Firestore)
- **Tutorial video auto-loop** in homepage che mostra il flusso end-to-end in 6 scene animate (~40 secondi)
- **Identità visiva DECA** — tema light con rosso corporate `#c41e3a`, blu `#004a99` e sfondo bianco, applicato uniformemente a home, editor, catalogo e analytics

## Sistema preventivi

Il cliente può inviare una richiesta di preventivo a DECA in due modi:

1. **Pulsante "Richiedi Preventivo"** — presente sia nella home sia nell'editor (in basso a destra, gradient rosso→blu DECA). Nell'editor costruisce il preventivo dagli oggetti attualmente in scena.
2. **Tramite DecAI** — se l'utente scrive in chat "voglio un preventivo", "vorrei fare un preventivo", ecc., l'intent viene intercettato localmente: DecAI conferma ("Ok, ti salvo l'attuale progetto e faccio il preventivo...") e apre la mail.

In entrambi i casi:

- Il progetto viene salvato in `localStorage['deca_saved_projects']`
- Viene scritto un documento nella collection Firestore `preventivi` con: `createdAt` (timestamp), `projectName`, `objectCodes`, `contactEmail`, `notes`, `hasConversation`, `conversation` (trascrizione chat DecAI, se presente), `origin` (`decai_chat` o `modal`), `userId`, `userEmail`, `userAgent`
- Si apre il client di posta precompilato con oggetto, lista prodotti e **un link `viewer.html` per ogni prodotto** — il destinatario clicca e vede il modello 3D ruotabile nel browser senza scaricare niente

Accanto al pulsante Preventivo c'è anche un pulsante secondario **"Contatta l'Ufficio Tecnico DECA"** (blu) che apre una mail precompilata verso l'ufficio tecnico.

**Nota**: la conversazione DecAI è visibile solo lato analytics (per comprendere le esigenze del cliente) — non viene inclusa nella mail inviata a DECA.

## Tutorial video (homepage)

Sezione "Come funziona — dall'editor alla richiesta preventivo in 30 secondi" sotto al benvenuto. Loop auto-play in 6 scene animate:

1. **Libreria prodotti**: card con 3D reali (CVM01, BVC, CDZ01, CVE01), la BVC target si illumina al passaggio del cursore
2. **Editor 3D**: modello BVC-431 con auto-rotazione nel viewport mock
3. **Chat DecAI**: l'utente chiede "Ci sono altre taglie della BVC?" — DecAI elenca BVC-331/361/431/532 — l'utente risponde "Ok perfetto, mandami un preventivo" — DecAI conferma
4. **CTA Richiedi Preventivo** con glow
5. **Mail precompilata** con link al viewer 3D
6. **Finale**: checkmark animato + "I nostri commerciali ti contatteranno nel più breve tempo possibile" + contatti

Implementazione self-contained (zero dipendenze, solo CSS+JS inline), cursore animato che si posiziona sugli elementi target, effetto typewriter sui messaggi chat, progress bar con 6 step.

## Analytics Dashboard (`analytics_dashboard.html`)

Dashboard custom (nessuna dipendenza da Google Analytics) che legge collezioni Firestore.

**Accesso riservato**: gate con Google Sign-In, consentito solo a `marco2024redaelli@gmail.com`. Utenti con altre email vengono automaticamente disconnessi. A livello di sicurezza, le regole Firestore (`isAdmin()`) limitano anche la lettura delle collection sensibili alla stessa email — la UI non è bypassabile da DevTools.

Pannelli:

- **Richieste Preventivo** (in cima, full-width): totali, % con conversazione DecAI, ultimi 7 giorni; lista espandibile con data/ora, email utente, codici prodotti, origine (DecAI/modal) e trascrizione chat
- **Visite al Sito**: totali, unici, ultimi 7 giorni + grafico linea 14 giorni
- **Chi ha Visitato il Sito**: lista visitatori identificati (nome + email) e anonimi, con conteggio visite e ultima visita
- **Analisi Abbandono (Funnel)**: visitatori → interazioni → configurazione → engagement
- **Profondita di Interazione**, **Sentiment per Categoria**, **Feature Request Ranking**, **Heatmap Zone**, **Simulazione di Vendita**

Collezioni Firestore usate: `site_visits`, `preventivi`, `analytics_sessions`, `model_feedback`, `feature_requests`, `annotations`.

## Libreria prodotti

Navigazione gerarchica a cartelle basata su `db_tree.json`, con breadcrumb e ricerca.

| Categoria | Contenuto |
|-----------|-----------|
| **CMP** | Componenti (organizzati per famiglia/tipo) |
| **PRD** | Prodotti (organizzati per codice prodotto) |

Ogni modello può avere associati file `.glb` (3D), `.pdf` (disegno tecnico) e `.xls` (distinta base/BOM).

Indici: `catalog.json`, `drawings_index.json`, `distinte_index.json`, `bom_database.json`.

## Comandi DecAI

**Ricerca e libreria:**

| Comando | Descrizione |
|---------|-------------|
| `[nome prodotto]` | Cerca per descrizione nella libreria PRD |
| `aggiungi [nome]` | Carica un modello .glb dalla libreria |
| `disegno [nome]` | Apre il disegno PDF associato |
| `distinta [nome]` | Apre la distinta Excel associata |

**Trasformazioni:**

| Comando | Descrizione |
|---------|-------------|
| `seleziona [nome]` | Seleziona un oggetto in scena |
| `sposta x y z` | Sposta l'oggetto selezionato |
| `ruota x y z` | Ruota in gradi |
| `colore [colore]` | Cambia colore (nome o #hex) |
| `accoppia` | Avvia il modo accoppiamento facce |
| `duplica [nome]` | Duplica un oggetto |
| `sistema` | Disponi tutti gli oggetti in griglia |

**Database:**

| Comando | Descrizione |
|---------|-------------|
| `search_bom [codice]` | Cerca nella distinta base |
| `search_drawing [codice]` | Cerca disegni tecnici |
| `search_distinta [codice]` | Cerca fogli di assemblaggio |

**Generazione 3D parametrica:**

| Comando | Descrizione | Backend | Latenza |
|---------|-------------|---------|---------|
| `genera cubo` | Cubo 1×1×1 grigio (template Blender veloce) | cube_template.py | ~1 s |
| `genera cubo 2x1x1 rosso` | Cubo con dimensioni e colore custom | cube_template.py | ~1 s |
| `genera [qualsiasi cosa]` | Generazione libera da descrizione naturale | Qwen3-Coder 30B + Blender | 30-90 s |
| *📎 foto* + testo libero | Vision Q&A sull'immagine | Qwen3-VL / Moondream (auto) | 5-25 s |
| *📎 foto* + `genera` | Image-to-3D: vision + code-gen + Blender | Qwen3-VL → Qwen3-Coder → Blender | 60-120 s |
| `fast: [prompt]` (con immagine) | Forza Moondream (veloce, qualità base) | Moondream | 3-5 s |
| `quality: [prompt]` (con immagine) | Forza Qwen3-VL 8B (qualità alta) | Qwen3-VL | 15-30 s |

Esempi:
- `genera cilindro blu alto 2 metri raggio 0.5`
- `genera tavolo rotondo con 4 gambe`
- `genera sedia in legno con schienale`
- Carica foto FESTO e scrivi `genera` → ricostruzione approssimativa dell'attuatore in primitive Blender

## Architettura di Generazione 3D (v5)

Il comando `genera` nel widget DecAI attiva una pipeline distribuita su 3 componenti:

```
Browser (glb_editor.html)
    │ POST /generate-llm | /chat-vision | /generate-from-image
    │ X-API-Key: ***                                                  [~50ms rete]
    ▼
deca-glb-server (FastAPI :8000)
    │
    ├─── socket TCP :9876 ──► Blender + addon BlenderMCP              [~2-5 s]
    │                          (esegue codice Python, esporta GLB)
    │
    ├─── HTTP :11434 ────────► Ollama
    │                          ├─ qwen3-coder:30b  (code generation)  [~40-70 s]
    │                          ├─ qwen3-vl:8b       (vision complessa)[~15-30 s]
    │                          └─ moondream:1.7b    (vision veloce)   [~3-5 s]
    │
    └─── S3 API ─────────────► Cloudflare R2                          [~0.5-1 s]
                              (upload GLB → URL pubblico HTTPS)

Browser riceve URL → gltfLoader.load(url) → model in scene            [<1 s]
```

**Tempi totali end-to-end** (su UFFTEC10: Windows 11, RTX 4000 Ada 20 GB, GPU acceleration attiva):

| Endpoint | Scenario tipico | Latenza totale | Breakdown |
|----------|-----------------|----------------|-----------|
| `POST /generate-glb` | `genera cubo 2x1x1 rosso` (template statico) | **~1-2 s** | Blender + R2 |
| `POST /chat-vision` (moondream) | immagine piccola, Q&A | **~3-7 s** | vision + JSON response |
| `POST /chat-vision` (qwen3-vl) | immagine complessa, Q&A | **~15-30 s** | vision + JSON response |
| `POST /generate-llm` | `genera sedia in legno` (testo libero) | **~50-90 s** | code-gen + Blender + R2 |
| `POST /generate-from-image` (moondream+coder) | foto semplice + `genera` | **~45-80 s** | vision veloce + code-gen + Blender + R2 |
| `POST /generate-from-image` (qwen3-vl+coder) | foto industriale + `genera` | **~60-120 s** | vision accurata + code-gen + Blender + R2 |

**Colli di bottiglia**:
- Qwen3-Coder 30B è il passo più lento (~40-70 s/richiesta) perché ha 30 B parametri totali anche se solo 3 B attivi (MoE).
- I tempi raddoppiano se Ollama deve **switchare** tra qwen3-vl → qwen3-coder sulla stessa GPU (cold-start del secondo modello, 10-30 s). Settare `OLLAMA_KEEP_ALIVE=30m` mantiene entrambi i modelli in VRAM e dimezza i tempi sulle richieste successive.
- Senza GPU (solo CPU), moltiplicare ogni tempo per 3-10×.

**Dispatch vision automatico** (server-side, in `server.py`):

| Immagine | Modello scelto | Motivazione |
|----------|----------------|-------------|
| Lato max < 400 px **OR** score < 0.4 | `moondream:latest` | Oggetti semplici, sfondo uniforme |
| Score ≥ 0.4 **AND** lato ≥ 400 px | `qwen3-vl:8b` | Scene dettagliate, componenti industriali |
| Override esplicito | Qualsiasi modello | Prefisso `fast:` / `quality:` nel prompt |

Lo "score" è una combinazione pesata di: edge density (50%), color variety (30%), dimensioni (20%), calcolata con Pillow in <100 ms.

**Guardrail**:
- GLB > 10 MB rifiutato (413 Payload Too Large)
- Token Python proibiti nel codice generato: `import os`, `subprocess`, `socket`, `open()`, `eval`, `exec`
- `think: False` passato dentro `options` per disabilitare reasoning su qwen3-* (evita consumo budget token inutile)
- Strip automatico di tag `<think>...</think>` residui nel content

**Sicurezza**: il socket BlenderMCP esegue Python arbitrario — esposizione via Cloudflare Tunnel richiede obbligatoriamente `GLB_API_KEY` nel `.env` del server, che il client passa come header `X-API-Key` (salvato in `localStorage.glb_server_api_key`).

## API REST (serve_editor.py)

Server locale (porta 3000) per controllo programmatico della scena:

- `POST /api/commands` — add_primitive, set_transform, set_material, delete, select, fit_camera, clear
- `GET /api/scene-info` — stato della scena (oggetti, posizioni, selezione)
- Primitive: box, sphere, cylinder, cone, torus, plane, capsule

## Scorciatoie tastiera

| Tasto | Azione |
|-------|--------|
| `W` | Modalità traslazione |
| `E` | Modalità rotazione |
| `R` | Modalità scala |
| `M` | Strumento misura |
| `ESC` | Annulla operazione |
| `Delete` | Elimina oggetto selezionato |
| `Ctrl+Z` | Annulla |
| `Ctrl+Y` | Ripristina |

## Struttura progetto

```
public/                     File web (Firebase Hosting)
  index.html                Home + lista progetti + richiesta preventivo
  glb_editor.html           Editor 3D (app principale, DecAI, preventivo)
  viewer.html               Viewer 3D condivisibile via link (Open Graph)
  analytics_dashboard.html  Dashboard metriche custom (visite, preventivi, funnel)
  chat_history.html         Storico chat DecAI
  catalog.json              Indice unificato dei modelli
  db_tree.json              Struttura gerarchica cartelle
  bom_database.json         Database distinte base (BOM)
  db/                       File serviti (CMP/ e PRD/)

DATABASE1/                  Archivio dati di progetto (sorgente)
  CMP/                      Componenti per famiglia
  PRD/                      Prodotti per codice

tools/                      Script CLI
  serve_editor.py           Server locale + API REST
  glb_modifier.py           Modifica GLB da terminale
  rebuild_catalog.py        Ricostruisce catalog.json
  build_bom_db.py           Costruisce bom_database.json
  create_training7.js       Generazione dati training AI

firebase.json               Configurazione Firebase Hosting
firestore.rules             Regole sicurezza Firestore
```

## Stack tecnologico

- **Frontend**: Three.js r170, MeshPhysicalMaterial (PBR), CSS2DRenderer, Google `<model-viewer>` per anteprime 3D. Home v6 `index_v6.html` (stile Linear.app) + reskin `v6_theme.css`
- **AI Q&A (v6)**: DecAI = **GLM-5.2** (Zhipu/Z.ai) via proxy `glm_proxy.py`; fallback locale Llama 3 8B QLoRA (Ollama / LM Studio)
- **AI Vision (v6)**: **GLM-4.6V** (Zhipu/Z.ai) per descrizione immagini e foto→3D
- **AI Generazione 3D** (v5):
  - Code generation: **Qwen3-Coder 30B MoE** (Q4_K_M, ~18 GB) via Ollama
  - Vision high-quality: **Qwen3-VL 8B** via Ollama
  - Vision veloce: **Moondream 1.7B** via Ollama (dispatch automatico)
  - Mesh engine: **Blender 4.x** + addon [BlenderMCP](https://github.com/ahujasid/blender-mcp) (socket TCP :9876)
- **GLB backend**: [deca-glb-server](https://github.com/marco2024redaelli-hash/deca-glb-server) — FastAPI + uvicorn, Python 3.11, stack minimalista (`fastapi`, `boto3`, `pillow`)
- **Object storage**: Cloudflare R2 (S3-compatibile) con dominio pubblico `r2.dev` + CORS configurato
- **Tunnel pubblico**: Cloudflare Quick Tunnel (`trycloudflare.com`) — migrazione futura a Named Tunnel `glb-api.deca.it`
- **Hosting**: Firebase Hosting + Firestore (piano Spark, no Cloud Functions)
- **Auth**: Firebase Authentication (Google / email)
- **Analytics**: tracking lato browser su collezioni Firestore (`site_visits`, `preventivi`, `chat_sessions`, ecc.), dashboard custom HTML+Chart.js
- **Identità visiva**: rosso DECA `#c41e3a`, blu `#004a99`, bianco, font Inter
- **GPU**: NVIDIA RTX 4000 Ada (20 GB VRAM) per Qwen3-Coder/VL inferenza locale

## Note

- `DATABASE1/` non viene deployata su Firebase — solo `public/` viene servito
- Il fine-tuning è stato eseguito con Unsloth + QLoRA in WSL2 (Ubuntu 22.04)
- Header Cross-Origin-Opener-Policy per compatibilità Google Auth
