export class BackofficeContractMissingError extends Error {
  constructor() {
    super("La documentation du backoffice n’est pas disponible. Les appels réels restent désactivés.")
    this.name = "BackofficeContractMissingError"
  }
}

export class BackofficeConfigurationError extends Error {
  constructor() {
    super("Configurez BACKOFFICE_URL et BACKOFFICE_TOKEN dans les variables serveur du projet.")
    this.name = "BackofficeConfigurationError"
  }
}
