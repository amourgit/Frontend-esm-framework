/** Origine d'une valeur, de la plus faible à la plus forte (règle C3). */
export type ConfigSource = 'default' | 'env-bridge' | 'core-runtime' | 'core-code';

/** Sources acceptées par `configureFramework` : « default » est réservée aux valeurs d'origine. */
export type WritableConfigSource = Exclude<ConfigSource, 'default'>;

export type ConfigKeyKind = 'string' | 'number' | 'boolean' | 'string[]' | 'record';

/**
 * Conversion d'une globale `window` en valeur de clé (pont d'environnement, ADR-14).
 * - `truthy` : `Boolean(valeur)`, reproduit `if (window.x)`.
 * - `strict-true` : `valeur === true`, reproduit `window.x === true`.
 * - `environment` : `'development'` si la valeur vaut exactement « development », sinon `'production'`.
 * - `string` : une chaîne (même vide) est conservée telle quelle ; toute autre valeur est traitée comme absente.
 * - `target` : `'android'` et `'ios'` sont conservés, toute autre valeur vaut `'web'`.
 */
export type BridgeTransform = 'truthy' | 'strict-true' | 'environment' | 'string' | 'target';

/** Globale `window` lue comme source « env-bridge » d'une clé. */
export interface ConfigKeyBridge {
  readonly global: string;
  readonly transform: BridgeTransform;
}

/** Définition d'une clé de configuration : source unique de vérité du type, du défaut et du caractère dynamique (règle C5). */
export interface ConfigKeyDefinition {
  /** Chemin pointé, ex. `http.suppressAuthChallengeHeader`. Unique, et jamais préfixe d'un autre chemin. */
  readonly path: string;
  readonly kind: ConfigKeyKind;
  /** La valeur `null` est acceptée (vrai pour désactiver un comportement). */
  readonly nullable?: boolean;
  /** Valeur par défaut : doit être IDENTIQUE à la valeur historique du framework (test `defaults-unchanged`). */
  readonly default: unknown;
  /** `true` : modifiable après `lockFrameworkConfig()` avec notification. `false` : verrouillée au démarrage (règle C4). */
  readonly dynamic: boolean;
  /** Paquet du framework qui lit cette clé. */
  readonly owner: string;
  /** Version du paquet de configuration où la clé est apparue. */
  readonly since: string;
  readonly min?: number;
  readonly max?: number;
  readonly oneOf?: ReadonlyArray<string>;
  /** Globale `window` alimentant cette clé (source « env-bridge »). Absente : la clé n'a pas de pont. */
  readonly bridge?: ConfigKeyBridge;
}

export interface EffectiveConfigurationEntry {
  readonly path: string;
  readonly value: unknown;
  readonly source: ConfigSource;
  readonly dynamic: boolean;
}

export type DeepPartial<T> =
  T extends ReadonlyArray<unknown> ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;
export type DeepReadonly<T> =
  T extends ReadonlyArray<infer U>
    ? ReadonlyArray<DeepReadonly<U>>
    : T extends object
      ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
      : T;

export interface ConfigureOptions {
  /** Origine des valeurs. Défaut : `core-code` (la plus forte). */
  source?: WritableConfigSource;
}

export interface ConfigStore<T = Record<string, any>> {
  configure(partial: DeepPartial<T>, options?: ConfigureOptions): void;
  /** Pose une valeur par chemin pointé (même validation, même priorité que `configure`). */
  set(path: string, value: unknown, options?: ConfigureOptions): void;
  /** Retire la valeur posée par une source ; la clé retombe sur la source inférieure puis sur le défaut. */
  unset(path: string, source: WritableConfigSource): void;
  get(): DeepReadonly<T>;
  effective(): ReadonlyArray<EffectiveConfigurationEntry>;
  onChange(path: string, listener: (value: unknown) => void): () => void;
  lock(): void;
  isLocked(): boolean;
}

/**
 * Contrat de configuration du framework (version 1, partielle).
 * Les clés sont ajoutées au fur et à mesure que chaque constante en dur est migrée (règle C1, tickets FW-22 et suivants) :
 * ne figurent ici que des clés dont le défaut a été vérifié dans le code existant.
 */
export interface FrameworkConfig {
  paths: {
    /** Base de l'API REST. */
    restBase: string;
    themeEndpoint: string;
    themeAppliedEndpoint: string;
    /** Base du SPA, valeur brute (pont : `window.spaBase`), sans `/` final garanti. Défaut `/`. */
    spaBase: string;
    /** Base de l'API (pont : `window.egenBase`). `null` : non fournie, `egenFetch` lève une erreur explicite. */
    apiBase: string | null;
  };
  platform: {
    /** Cible de build (pont : `window.egenTarget`). Absente ou invalide : `web`. */
    target: 'web' | 'android' | 'ios';
  };
  http: {
    /** Nom de l'en-tête envoyé pour supprimer le défi d'authentification du navigateur ; `null` = ne pas l'envoyer. */
    suppressAuthChallengeHeader: string | null;
  };
  offline: {
    /** Mode hors ligne des données (pont : `window.offlineEnabled`). */
    enabled: boolean;
    serviceWorker: {
      /** Service worker actif (pont : `window.serviceWorkerEnabled`). */
      enabled: boolean;
    };
  };
  dev: {
    /** Contournement d'authentification de développement (pont : `window.egenDevNoAuth === true`). */
    authBypass: boolean;
    /** Environnement d'exécution (pont : `window.spaEnv`) ; toute valeur autre que « development » vaut `production`. */
    environment: 'development' | 'production';
  };
}
