# Worker d'edició de la biblioteca

Aquest Worker autentica l'usuari amb GitHub i permet actualitzar exclusivament
`estat` i `valoracio` a les fitxes publicades del repositori `adriavallsj/biblioteca`.

## Requisits

- Un compte de Cloudflare amb Workers i KV.
- Node.js i npm per executar Wrangler.
- Una GitHub App instal·lada només al repositori `adriavallsj/biblioteca`.
- Permís de la GitHub App: **Contents: Read and write**.
- Capacitat d'inici de sessió d'usuari activada a la GitHub App, amb callback:
  `https://<nom-del-worker>.<compte>.workers.dev/auth/callback`

La clau privada de la GitHub App i el seu client secret s'han de desar com a
secrets de Cloudflare Worker. No s'han d'afegir a aquest repositori.

## Configuració inicial

Executa les comandes de Wrangler des de `worker/`. Cal tenir Node.js i npm
instal·lats. Autentica Wrangler al teu compte de Cloudflare:

   ```sh
   cd worker
   npx wrangler login
   ```

1. Crea un namespace KV i copia l'identificador retornat a
   `kv_namespaces[0].id` de `wrangler.toml`:

   ```sh
   npx wrangler kv namespace create SESSIONS
   ```

2. Desplega una primera versió per obtenir l'adreça `workers.dev`:

   ```sh
   npx wrangler deploy
   ```

3. Crea una GitHub App privada només per al teu compte:
   - Permís de repositori **Contents: Read and write**.
   - Instal·la-la només al repositori `adriavallsj/biblioteca`.
   - Configura el callback amb l'adreça del Worker acabada en `/auth/callback`.
   - Copia el client ID, el client secret, l'App ID, l'ID d'instal·lació i crea
     una clau privada.
4. Desa els valors secrets amb `npx wrangler secret put`. Wrangler demanarà cada
   valor de manera interactiva:

   ```sh
   npx wrangler secret put GITHUB_APP_CLIENT_ID
   npx wrangler secret put GITHUB_APP_CLIENT_SECRET
   npx wrangler secret put GITHUB_APP_ID
   npx wrangler secret put GITHUB_APP_INSTALLATION_ID
   npx wrangler secret put GITHUB_APP_PRIVATE_KEY
   ```

   En enganxar la clau privada, inclou les línies `BEGIN/END PRIVATE KEY`.
5. Torna a desplegar el Worker:

   ```sh
   npx wrangler deploy
   ```

La URL resultant és també l'adreça de l'API que consumirà la web. El primer
desplegament només publica el servei; com que encara no està connectat a la web
i no té secrets, no permet iniciar sessió ni editar.

## API

- `GET /auth/login`: inicia OAuth amb GitHub.
- `GET /auth/callback`: valida l'estat i només crea una sessió per a
  `adriavallsj`.
- `GET /api/session`: consulta la sessió amb un token Bearer.
- `POST /api/books/:slug`: accepta `{ "field": "estat" | "valoracio", "value": ... }`.
- `POST /api/logout`: revoca la sessió actual.

Les sessions són aleatòries, s'emmagatzemen a KV durant vuit hores (només se'n
desa l'empremta SHA-256) i només es retornen després de validar el compte GitHub
autoritzat. El flux OAuth valida `state` i utilitza PKCE. L'API restringeix CORS
a l'origen GitHub Pages configurat i rebutja fitxes no publicades, la fitxa de
prova i qualsevol camp o valor fora de la llista permesa. Les actualitzacions
utilitzen el SHA actual del fitxer; si hi ha una edició concurrent, no
sobreescriuen el canvi i retornen un conflicte.

## Proves locals

```sh
cd worker
node --test src/index.test.js
```
