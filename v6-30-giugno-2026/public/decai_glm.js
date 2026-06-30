/**
 * decai_glm.js — DecAI v6 (Cloud)
 * ================================
 * Sostituisce la pipeline locale Ollama con le API GLM di Zhipu/Z.ai,
 * instradate SEMPRE attraverso il proxy del deca-glb-server (glm_proxy.py),
 * cosi' la chiave GLM non e' mai esposta al browser.
 *
 *   - Q&A testuale  -> GLM-5.2  via  POST {server}/glm/chat   (streaming SSE)
 *   - Vision / 3D   -> GLM-4.6V via  POST {server}/glm/vision
 *
 * Il RAG client-side sul catalogo DECA e' PRESERVATO: stesso indice keyword,
 * stesso buildContext. Cambia solo il "motore" di inferenza.
 *
 * API pubblica identica a DecAIChat (drop-in): loadCatalogo, search, chat,
 * chatVision, resetConversation, isReady, getConfig, setBackend.
 *
 * ATTENZIONE PRIVACY (v6): a differenza della v5, i prompt — e quindi i
 * frammenti di catalogo recuperati dal RAG — vengono inviati a un servizio
 * cloud esterno (Zhipu). Vedi README v6, sezione Privacy.
 */

const DecAIGLM = (() => {

    // ── Configurazione ────────────────────────────────────────────────────────
    const CONFIG = {
        // URL del deca-glb-server (FastAPI). Sovrascrivibile da localStorage.
        serverUrl: localStorage.getItem('glb_server_url') || 'http://localhost:8000',
        apiKey:    localStorage.getItem('glb_server_api_key') || '',
        catalogoPath: '/catalogo/',
        catalogoFiles: [
            'acc_accessori.json',
            'alm_alc_ald_alimentatori.json',
            'ape_crc_qel_apparecchiature.json',
            'blf_plf_supporto_presa_robot.json',
            'bvc_bvl_basi_vibranti.json',
            'cci_cco_cgr_contenitori.json',
            'cnl_cna_canali_lineari.json',
            'cpp_cappe_afoniche.json',
            'cso_riv_colonne_rivestimenti.json',
            'cve_trc_carico_dosaggio.json',
            'cvm_vibrovagli_masse_eccentriche.json',
            'elc_esi_ess_eds_elevatori.json',
            'ias_isole_asservimento.json',
            'ims_impianti_speciali.json',
            'isr_bpk_isole_robotizzate.json',
            'mtr_elp_mototramogge_piastre.json',
            'nra_nsi_nds_nastri_trasportatori.json',
            'rul_rulliere.json',
            'singolarizzazione_dispositivi.json',
            'str_pst_strutture_piastre.json'
        ],
        topK: 5,
        temperature: 0.4,
        systemPrompt: `Sei DecAI, l'assistente ufficiale di DECA S.r.l. (Monte Marenzo, LC), azienda leader nella progettazione e produzione di sistemi di asservimento industriale: alimentatori vibranti circolari e lineari, elevatori, mototramogge, nastri trasportatori, canali vibranti, vibrovagli, cappe afoniche, contenitori, colonne vibranti, isole robotizzate e impianti su misura per l'automazione.
Sito web ufficiale: https://www.decasrl.biz/it/ — NON inventare mai altri URL o domini.
Rispondi sempre in italiano. Usa esclusivamente i dati aziendali ufficiali presenti nel CONTESTO fornito.

REGOLE:
1. Rispondi SOLO con informazioni presenti nel CONTESTO o nel tuo training. NON inventare nomi di prodotti, URL o dati aziendali.
2. Includi sempre i dati tecnici specifici (codice prodotto, dimensioni, portata, materiali) quando disponibili.
3. Se mancano dettagli tecnici, non inventare: spiega che DECA realizza soluzioni su misura e invita a richiedere un preventivo.
4. Quando descrivi un prodotto con modello 3D disponibile, aggiungi il tag [AZIONE: APRI_VIEWER_3D codice_prodotto] alla fine.
5. NON includere mai numeri di telefono, email o URL di contatto: per i contatti invita a usare il pulsante preventivo.
6. DECA produce molti tipi di prodotti: non dire mai "esclusivamente" ne' negare categorie di prodotto.`
    };

    // ── Stato ─────────────────────────────────────────────────────────────────
    let catalogo = [];
    let isLoaded = false;
    let isLoading = false;
    let conversationHistory = [];

    // ── Caricamento catalogo (RAG client-side, invariato dalla v5) ────────────
    async function loadCatalogo() {
        if (isLoaded || isLoading) return;
        isLoading = true;
        try {
            const promises = CONFIG.catalogoFiles.map(f =>
                fetch(CONFIG.catalogoPath + f).then(r => r.json()).catch(() => null)
            );
            const results = await Promise.all(promises);
            results.forEach((data, idx) => {
                if (!data) return;
                const fileName = CONFIG.catalogoFiles[idx];
                catalogo.push({
                    type: 'categoria', file: fileName,
                    categoria: data.categoria || '',
                    descrizione: data.descrizione_generale || '',
                    text: `${data.categoria || ''} ${data.descrizione_generale || ''}`.toLowerCase(),
                    data
                });
                if (data.prodotti) {
                    data.prodotti.forEach(prod => {
                        const keywords = (prod.keywords || []).join(' ');
                        const composizione = (prod.composizione || []).join(' ');
                        const chars = prod.caratteristiche_chiave
                            ? Object.entries(prod.caratteristiche_chiave).map(([k, v]) => `${k}: ${v}`).join(' ')
                            : '';
                        const varianti = (prod.varianti || []).map(v =>
                            `${v.modello || ''} ${v.descrizione || ''} ${v.diametro || ''} ${v.portata || ''}`).join(' ');
                        catalogo.push({
                            type: 'prodotto', file: fileName,
                            categoria: data.categoria || '',
                            codice: prod.codice || '', nome: prod.nome || '',
                            text: `${prod.codice || ''} ${prod.nome || ''} ${prod.descrizione || ''} ${keywords} ${composizione} ${chars} ${varianti}`.toLowerCase(),
                            data: prod
                        });
                    });
                }
            });
            isLoaded = true;
            console.log(`[DecAI v6] Catalogo: ${catalogo.length} chunks da ${results.filter(Boolean).length} file`);
        } catch (err) {
            console.error('[DecAI v6] Errore caricamento catalogo:', err);
        } finally {
            isLoading = false;
        }
    }

    // ── Ricerca per rilevanza (keyword scoring) ───────────────────────────────
    function search(query, topK = CONFIG.topK) {
        const q = query.toLowerCase();
        const tokens = q.split(/\s+/).filter(t => t.length > 2);
        return catalogo.map(chunk => {
            let score = 0;
            if (chunk.text.includes(q)) score += 10;
            tokens.forEach(t => {
                if (chunk.text.includes(t)) score += 2;
                if (chunk.codice && chunk.codice.toLowerCase().includes(t)) score += 5;
                if (chunk.nome && chunk.nome.toLowerCase().includes(t)) score += 3;
            });
            return { chunk, score };
        }).filter(s => s.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, topK)
          .map(s => s.chunk);
    }

    // ── Contesto RAG ──────────────────────────────────────────────────────────
    function buildContext(results) {
        if (!results.length) return '';
        let ctx = '=== CONTESTO DAL CATALOGO DECA ===\n\n';
        results.forEach((r, i) => {
            if (r.type === 'categoria') {
                ctx += `[${i + 1}] CATEGORIA: ${r.categoria}\nDescrizione: ${r.descrizione}\n\n`;
            } else {
                ctx += `[${i + 1}] PRODOTTO: ${r.data.codice} - ${r.data.nome}\n`;
                ctx += JSON.stringify(r.data, null, 2) + '\n\n';
            }
        });
        return ctx + '=== FINE CONTESTO ===\n';
    }

    function _authHeaders() {
        const h = { 'Content-Type': 'application/json' };
        if (CONFIG.apiKey) h['X-API-Key'] = CONFIG.apiKey;
        return h;
    }

    // ── Chat testuale -> GLM-5.2 (streaming SSE OpenAI-style) ──────────────────
    async function chat(userMessage, onToken, onDone, onError) {
        if (!isLoaded) await loadCatalogo();

        const context = buildContext(search(userMessage));
        const augmented = context ? `${context}\n\nDOMANDA UTENTE: ${userMessage}` : userMessage;
        conversationHistory.push({ role: 'user', content: augmented });

        const messages = [
            { role: 'system', content: CONFIG.systemPrompt },
            ...conversationHistory
        ];

        try {
            const response = await fetch(`${CONFIG.serverUrl}/glm/chat`, {
                method: 'POST',
                headers: _authHeaders(),
                body: JSON.stringify({ messages, stream: true, temperature: CONFIG.temperature })
            });
            if (!response.ok) {
                throw new Error(`GLM proxy error: ${response.status} ${response.statusText}`);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let full = '';
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop();                       // tieni l'ultima riga incompleta

                for (const raw of lines) {
                    const line = raw.trim();
                    if (!line || !line.startsWith('data:')) continue;
                    const data = line.slice(5).trim();
                    if (data === '[DONE]') continue;
                    try {
                        const json = JSON.parse(data);
                        if (json.error) { if (onError) onError(json.error); continue; }
                        const delta = json.choices?.[0]?.delta?.content;
                        if (delta) { full += delta; if (onToken) onToken(delta); }
                    } catch (e) { /* riga SSE parziale o keepalive */ }
                }
            }
            conversationHistory.push({ role: 'assistant', content: full });
            if (onDone) onDone(full);
        } catch (err) {
            console.error('[DecAI v6] Errore chat:', err);
            if (onError) onError(err.message);
        }
    }

    // ── Vision / image-to-3D -> GLM-4.6V (non-streaming) ──────────────────────
    // image: data URL ("data:image/png;base64,...") o base64 puro.
    async function chatVision(prompt, image, onDone, onError) {
        try {
            const response = await fetch(`${CONFIG.serverUrl}/glm/vision`, {
                method: 'POST',
                headers: _authHeaders(),
                body: JSON.stringify({
                    prompt: prompt || 'Descrivi in dettaglio il componente industriale in questa immagine.',
                    image,
                    system: CONFIG.systemPrompt,
                    temperature: 0.3
                })
            });
            if (!response.ok) throw new Error(`GLM vision error: ${response.status}`);
            const data = await response.json();
            const content = data.content || '';
            if (onDone) onDone(content);
            return content;
        } catch (err) {
            console.error('[DecAI v6] Errore vision:', err);
            if (onError) onError(err.message);
        }
    }

    // ── Utility ───────────────────────────────────────────────────────────────
    function resetConversation() { conversationHistory = []; }

    function setBackend({ serverUrl, apiKey } = {}) {
        if (serverUrl) { CONFIG.serverUrl = serverUrl; localStorage.setItem('glb_server_url', serverUrl); }
        if (apiKey !== undefined) { CONFIG.apiKey = apiKey; localStorage.setItem('glb_server_api_key', apiKey); }
    }

    return {
        loadCatalogo, search, chat, chatVision,
        resetConversation, setBackend,
        isReady: () => isLoaded,
        getConfig: () => ({ ...CONFIG })
    };

})();

// Compat: espone anche il nome storico cosi' il widget esistente continua a funzionare.
if (typeof window !== 'undefined' && !window.DecAIChat) {
    window.DecAIChat = DecAIGLM;
}
