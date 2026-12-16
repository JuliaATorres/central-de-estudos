// Cliente de prova OIDC: ID token em memória, enviado somente ao backend HTTPS
// explicitamente configurado, sem cookies, URL, storage ou redirects.
export class GooglePreviewSession {
  #token = null;
  #epoch = 0;
  #origin;
  #fetch;

  constructor(origin, fetcher = globalThis.fetch.bind(globalThis)) {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:' || parsed.origin !== origin || parsed.username || parsed.password) {
      throw new Error('Configure a origem HTTPS exata da API.');
    }
    this.#origin = origin;
    this.#fetch = fetcher;
  }

  get signedIn() { return this.#token !== null; }

  signOut() {
    this.#epoch++;
    this.#token = null;
  }

  async #request(path, token) {
    if (!token || !['/auth/me', '/catalogo'].includes(path)) {
      throw new Error('Acesso não autorizado.');
    }
    const fetcher = this.#fetch;
    let response;
    try {
      response = await fetcher(this.#origin + path, {
        headers: {Authorization: 'Bearer ' + token},
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      });
    } catch {
      const err = new Error('Não foi possível conectar à API.');
      err.code = 'NETWORK';
      throw err;
    }
    if (!response.ok) {
      const err = new Error(response.status === 401 ? 'Entre novamente com o Google.' :
        response.status === 403 ? 'Conta não autorizada.' : 'Serviço indisponível.');
      err.status = response.status;
      throw err;
    }
    return response.json();
  }

  async signIn(credential) {
    this.signOut();
    const epoch = this.#epoch;
    if (typeof credential !== 'string' || credential.length > 8192 ||
        !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(credential)) {
      throw new Error('Credencial Google inválida.');
    }
    const identity = await this.#request('/auth/me', credential);
    if (identity.authenticated !== true || epoch !== this.#epoch) {
      throw new Error('Login não confirmado.');
    }
    this.#token = credential;
    // Não devolva o token. Identificador estável só retorna após autenticação.
    return identity;
  }

  async readCatalog() {
    const epoch = this.#epoch;
    try {
      const data = await this.#request('/catalogo', this.#token);
      if (epoch !== this.#epoch) throw new Error('Sessão encerrada.');
      return data;
    } catch (err) {
      if (epoch === this.#epoch && (err.status === 401 || err.status === 403)) this.signOut();
      throw err;
    }
  }
}
