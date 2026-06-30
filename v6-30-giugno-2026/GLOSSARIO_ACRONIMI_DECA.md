# Glossario acronimi prodotti Deca — risposta per product_glossary.json

**Fonte (classificazione generale prodotti):** cartella `public/catalogo/` di questo progetto
(21 file JSON, mirror in `pages_dist/catalogo/`). Ogni file contiene `nome` e `descrizione`
ufficiali Deca Srl per ogni famiglia/prodotto. Questi sono i significati REALI, verificati.

Produttore: Deca Srl — Monte Marenzo (LC), Italia.

---

## Risposta secca per i ~15 acronimi `verificato: false`

Una riga per acronimo. Usa questi valori per `nome` e `descrizione_tipo`, poi metti `verificato: true`.

| Codice | nome (corretto) | descrizione_tipo (significato Deca reale) |
|--------|-----------------|-------------------------------------------|
| **IAS** | Isola di asservimento | Sistema compatto per orientamento, selezione e incolonnamento di particolari in linee di assemblaggio/confezionamento. NON "isola di selezione": il termine Deca è "isola di asservimento". |
| **BVC** | Base vibrante circolare | Base vibrante circolare (6 taglie per diametro) per selezione e orientamento dei particolari nelle isole di asservimento. |
| **BVL** | Base vibrante lineare | Base vibrante lineare per trasporto e incolonnamento dei particolari orientati. |
| **CCI** | Contenitore cilindrico | Tazza cilindrica montata su BVC, pareti dritte verticali. Anche in inox AISI 304/316. |
| **CCO** | Contenitore conico | Tazza conica montata su BVC. Anche in inox AISI 304/316. |
| **CGR** | Contenitore a gradini | Tazza a gradini montata su BVC. Anche in inox AISI 304/316. |
| **CVE** | Canale vibrante | Canale vibrante per dosaggio/alimentazione controllata, su base vibrante lineare o con elettromagnete appeso. È un sistema di carico/dosaggio, **non** un "convogliatore". |
| **CVM** | Canale vibrante a masse eccentriche / vibrovaglio | Canale vibrante a masse eccentriche ad alta capacità (unidirezionale, bidirezionale, vibrovaglio per vagliatura). |
| **TRC** | Tramoggia chiusa | Tramoggia chiusa per dosaggio, su base vibrante lineare o elettromagnete appeso. |
| **MTR** | Mototramoggia a bocca semplice | Elevatore di carico compatto a bocca semplice, piccole-medie capacità (60–120 L). È mototramoggia, **non** "modulo di trasferimento/motorizzazione". |
| **ELP** | Elevatore a piastre | Elevatore per sollevamento di pezzi piatti/sottili (piastre, rondelle, lamierini), azionamento pneumatico o elettrico. |
| **ELC** | Elevatore di carico a bocca semplice | Elevatore che porta i particolari sfusi dal pavimento/tramoggia al contenitore dell'isola. |
| **ESS** | Elevatore di carico a sedia superiore | Variante dell'elevatore di carico con sedia superiore. |
| **ALM** | Alimentatore meccanico | Alimentatore meccanico a selezione/orientamento con aria e trappole meccaniche (alternativa ai vibratori). AISI 304. **Non** "allarme". |
| **CNL** | Canale lineare di polmonatura | Canale montato su BVL per trasporto e incolonnamento in accumulo dei particolari orientati. È un nastro/canale, coerente col gruppo. |
| **CPP** | Cappa afonica | Involucro insonorizzante per isole di asservimento (alluminio + pannelli Dbond fonoassorbenti). **Non** un prodotto generico. |
| **SCS** | Scassettatore | Dispositivo di singolarizzazione (svuota cassette/alimenta a monte). |

### NRC / NDS / NRA — chiarimento importante
Il gruppo nastri trasportatori Deca ha **tre** codici reali (file `nra_nsi_nds_nastri_trasportatori.json`):

- **NRA** = Nastro trasportatore rettilineo
- **NSI** = Nastro trasportatore a sedia inferiore
- **NDS** = Nastro trasportatore a doppia sedia

Ogni tipo ha 4 varianti di tappeto (01 tela, 02 table top, 03 tapparella metallica, 04 tapparelle modulari plastiche).
**`NRC` non esiste** nella classificazione Deca: è quasi certamente un refuso per NRA/NSI/NDS. Verifica nel glossario se "NRC" è un OCR/typo di uno di questi e correggilo, oppure rimuovilo.

---

## Acronimi aggiuntivi presenti in catalogo (utili se compaiono altrove)

- **CNA** = Canale lineare ad aria (montato su BVL)
- **ESI** = Elevatore di carico a sedia inferiore
- **EDS** = Elevatore a doppia sedia
- **ALC** = Alimentatore centrifugo
- **ALD** = Alimentatore a doppio disco
- **IMS** = Impianti speciali
- **ISR / BPK** = Isole robotizzate
- **BLF / PLF** = Supporto presa robot
- **APE / CRC / QEL** = Apparecchiature
- **CSO / RIV** = Colonne / Rivestimenti
- **STR / PST** = Strutture / Piastre
- **RUL** = Rulliere
- **ACC** = Accessori
- **TRA** = Traslatore · **CDZ** = Cadenzatore · **SFP** = Stazione fissa di prelievo (singolarizzazione)

---

## Procedura per sbloccare le 70 bozze (lato altro progetto)

1. Apri `data/product_glossary.json`.
2. Per ogni acronimo `verificato: false`, sostituisci `nome` e `descrizione_tipo` con i valori della tabella sopra.
3. Imposta `verificato: true`.
4. Gestisci il caso NRC (refuso → NRA/NSI/NDS).
5. Rilancia `generate_scheda_stubs.py --force` poi `build_static_site.py`.
