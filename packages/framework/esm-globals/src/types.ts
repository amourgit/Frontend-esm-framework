import type { i18n } from 'i18next';

declare global {
  const __webpack_share_scopes__: Record<
    string,
    Record<string, { loaded?: 1; get: () => Promise<unknown>; from: string; eager: boolean }>
  >;

  // eslint-disable-next-line no-var
  var __webpack_init_sharing__: (scope: string) => Promise<void>;

  interface Window {
    /**
     * Easily copies a text from an element.
     * @param source The source element carrying the text.
     */
    copyText(source: HTMLElement): void;
    /**
     * Gets the Egen SPA base path with a trailing slash.
     */
    getEgenSpaBase(): string;
    /**
     * Starts the Egen SPA application.
     * @param config The configuration to use for running.
     */
    initializeSpa(config: SpaConfig): void;
    /**
     * Indicates whether offline mode is enabled in this install or not.
     * This is used to determine whether offline functionality is present or not.
     */
    offlineEnabled: boolean;
    /** `true` si un service worker est installé. Distinct de `offlineEnabled` (données hors ligne) : voir `SpaConfig.serviceWorker`. */
    serviceWorkerEnabled: boolean;
    /**
     * Gets the API base path, e.g. /egen
     */
    egenBase: string;
    /**
     * Gets the SPA base path, e.g. /egen-civitas/spa
     */
    spaBase: string;
    /**
     * Set by the app shell. Indicates whether the app shell is running in production, development, or test mode.
     */
    spaEnv: SpaEnvironment;
    /**
     * The build number of the app shell. Set when the app shell is built by webpack.
     */
    spaVersion: string;
    /**
     * Gets the installed modules, which are tuples consisting of the module's name and exports.
     */
    installedModules: Array<[string, EgenAppRoutes]>;
    /**
     * The i18next instance for the app.
     */
    i18next: i18n;

    /**
     * Cible de build de ce SPA. Posée au build par le pont EGEN_TARGET → window.egenTarget
     * (esm-app-shell/rspack.config.js + src/index.ejs), UNIQUEMENT pour les cibles natives.
     * Absente = "web". À lire via `getEgenTarget()` plutôt que directement.
     */
    egenTarget?: EgenTarget;

    // ── Tenant system globals ──────────────────────────────────────────────
    // Injectées par le shell (esm-app-shell/rspack.config.js + src/index.ejs)
    // à partir des variables EGEN_TENANT_* de .env. Lues par @egen-civitas/esm-tenant/config/env.ts.
    // C'est l'UNIQUE canal de configuration par environnement — il n'existe
    // pas d'équivalent `import.meta.env` fonctionnel dans ce projet (rspack).
    //
    // Refonte du 8 août 2026 : plus de registry de tenants ni de thème piloté
    // par tenant côté frontend (egenTenantRegistryUrl / egenTenantApplyTheme
    // retirés) — voir @egen-civitas/esm-tenant/src/types.ts.

    /**
     * Mode du système tenant : "off" | "single" | "multi".
     * Depuis EGEN_TENANT_MODE.
     * @default "off"
     */
    egenTenantMode?: 'off' | 'single' | 'multi';

    /**
     * Identifiant du tenant actif (mode "single") ou tenant par défaut.
     * Depuis EGEN_TENANT_ID.
     */
    egenTenantId?: string;

    /**
     * "true" | "false" — active la persistance localStorage du tenant actif.
     * Depuis EGEN_TENANT_PERSIST.
     */
    egenTenantPersist?: string;

    /**
     * Ordre des stratégies de résolution, CSV.
     * Ex: "subdomain,jwt,localStorage"
     * Depuis EGEN_TENANT_RESOLUTION_ORDER.
     */
    egenTenantResolutionOrder?: string;

    /**
     * Préfixe de path URL pour la stratégie "path".
     * Ex: "/t/" pour /t/{tenantSlug}/...
     * Depuis EGEN_TENANT_PATH_PREFIX.
     */
    egenTenantPathPrefix?: string;

    /**
     * Claim JWT portant l'ID tenant. Ex: "tenantId", "tid", "org".
     * Depuis EGEN_TENANT_JWT_CLAIM.
     */
    egenTenantJwtClaim?: string;

    /**
     * Domaine racine explicite (ex: "egen.gabon.gov.ga"), utilisé pour toute
     * dérivation hostname ↔ sous-domaine tenant (voir
     * @egen-civitas/esm-tenant utils/domain-utils.ts). Depuis EGEN_TENANT_ROOT_DOMAIN.
     */
    egenTenantRootDomain?: string;

    // ── Système de contexte organisationnel (Espace / Site) ─────────────────
    // Injecté par le même pont `.env` → `window.*` que le tenant (voir
    // packages/shell/esm-app-shell/rspack.config.js, `egen develop` et le
    // serveur de production du Core). Toutes les valeurs sont des CHAÎNES :
    // c'est ce que transporte le pont, la normalisation (booléens,
    // énumérations) est faite par le lecteur côté Core.
    // Le framework ne porte AUCUNE logique de ce système : il ne fait que
    // relayer les variables `EGEN_CTX_*`.

    /**
     * Interrupteur maître du système de contexte : "off" | "spaces" | "full".
     * Depuis EGEN_CTX_MODE.
     * @default "off"
     */
    egenCtxMode?: 'off' | 'spaces' | 'full';

    /** Espace actif par défaut (identifiant). Depuis EGEN_CTX_DEFAULT_SPACE. */
    egenCtxDefaultSpace?: string;

    /**
     * Nom affiché de l'Espace par défaut du système. Depuis EGEN_CTX_DEFAULT_SPACE_NAME.
     * Exigé par le Core dès que le système est actif (la validation se fait côté Core, pas ici).
     */
    egenCtxDefaultSpaceName?: string;

    /**
     * Nom affiché du Site par défaut du système. Depuis EGEN_CTX_DEFAULT_SITE_NAME.
     * Exigé par le Core en mode complet (la validation se fait côté Core, pas ici).
     */
    egenCtxDefaultSiteName?: string;

    /** Nom d'un gabarit d'amorçage intégré. Depuis EGEN_CTX_PRESET. */
    egenCtxPreset?: string;

    /** URL ou chemin d'un gabarit d'amorçage externe. Depuis EGEN_CTX_BOOTSTRAP_URL. */
    egenCtxBootstrapUrl?: string;

    /** "on" | "off" — autorise l'administration du contexte. Depuis EGEN_CTX_ADMIN. */
    egenCtxAdmin?: string;

    /** Privilège exigé pour l'administration du contexte. Depuis EGEN_CTX_ADMIN_PRIVILEGE. */
    egenCtxAdminPrivilege?: string;

    /** "true" | "false" — verrouille la structure (administration en lecture seule). Depuis EGEN_CTX_LOCK. */
    egenCtxLock?: string;

    /** "memory" | "local" | "http" — adaptateur de persistance. Depuis EGEN_CTX_PERSIST. */
    egenCtxPersist?: string;

    /** URL du point d'accès de l'adaptateur "http". Depuis EGEN_CTX_PERSIST_URL. */
    egenCtxPersistUrl?: string;

    /** "true" | "false" — mémorise l'espace actif entre deux visites. Depuis EGEN_CTX_REMEMBER. */
    egenCtxRemember?: string;

    /** "true" | "false" — reflète l'espace actif dans l'URL. Depuis EGEN_CTX_URL_SYNC. */
    egenCtxUrlSync?: string;

    /** Nom du paramètre d'URL de l'espace actif. Depuis EGEN_CTX_SPACE_PARAM. */
    egenCtxSpaceParam?: string;

    /** "true" | "false" — préfixe les clés de stockage par le tenant actif. Depuis EGEN_CTX_TENANT_SCOPED. */
    egenCtxTenantScoped?: string;

    // ── Bypass d'authentification dev ───────────────────────────────────────
    // Injecté au RUNTIME (serve-time), pas au build-time.
    //
    // Contrairement à egenTenantMode/egenAi* ci-dessus (injectés dans le HTML
    // au moment où esm-app-shell est COMPILÉ), ce flag est injecté par
    // `egen develop` (voir packages/tooling/egen/src/commands/develop.ts)
    // au moment où il SERT le fichier index.html — parce que, depuis la
    // séparation Frontend-esm-framework / Frontend-esm-core,
    // @egen-civitas/esm-app-shell est un paquet npm PRÉ-COMPILÉ : son bundle
    // est figé une fois pour toutes au build du framework (rspack DefinePlugin
    // y a déjà remplacé `process.env.EGEN_DEV_NO_AUTH` par la valeur qui
    // existait À CE MOMENT-LÀ, presque toujours "false" puisque le repo
    // framework n'a pas connaissance du .env de l'app consommatrice).
    // `egen develop` ne rebuild jamais ce paquet — il sert son dist/ tel
    // quel — donc aucune variable de build ne peut plus l'atteindre. Seule
    // une valeur posée sur `window` APRÈS que la page soit servie (donc
    // après coup, sans recompilation) peut encore changer son comportement.
    //
    // Lu par @egen-civitas/esm-api → isDevAuthBypassEnabled() (canal
    // prioritaire ; le check historique `process.env.EGEN_DEV_NO_AUTH`
    // reste en fallback pour les builds compilés directement depuis les
    // sources, ex. `rspack serve` sur une app individuelle).
    egenDevNoAuth?: boolean;
    /**
     * URL same-origin du flux de logs du terminal (`egen develop` uniquement) : `<url>/stream` (SSE)
     * et `<url>/history`. Absente en production.
     */
    egenLogsUrl?: string;
  }
}

export type SpaEnvironment = 'production' | 'development' | 'test';

export interface ImportMap {
  imports: Record<string, string>;
  /**
   * Noms alternatifs d'un module : `{ "<alias>": "<nom réel dans imports>" }`. Utilisé par `importDynamic`
   * quand un espace de noms (ex. i18n) diffère du nom du paquet. Une clé présente dans `imports` prime
   * toujours sur un alias. Facultatif ; ignoré par les versions antérieures.
   */
  aliases?: Record<string, string>;
}

/**
 * The configuration passed to the app shell initialization function
 */
export interface SpaConfig {
  /**
   * The base path or URL for the Egen API / endpoints.
   */
  apiUrl: string;
  /**
   * The base path for the SPA root path.
   */
  spaPath: string;
  /**
   * The environment to use.
   * @default production
   */
  env?: SpaEnvironment;
  /**
   * URLs of configurations to load in the system.
   */
  configUrls?: Array<string>;
  /**
   * Active le mode hors ligne : données locales, éléments d'interface sensibles à la connectivité (pages et extensions
   * `online` / `offline`), événements de connectivité. Installe aussi un service worker sauf si `serviceWorker` est
   * précisé.
   * @default false
   */
  offline?: boolean;
  /**
   * Installe un service worker (cache des ressources, précache des dépendances statiques). Indépendant de `offline` :
   * une cible native embarque ses fichiers dans le binaire, n'a pas besoin de service worker, mais garde le mode hors
   * ligne des données.
   * @default la valeur de `offline` (comportement historique : l'un entraînait l'autre)
   */
  serviceWorker?: boolean;
}

/** @internal */
export type RouteDefinition = RegExp | string | boolean;

/** @internal */
type AppComponent = {
  appName: string;
};

/**
 * A definition of a page extracted from an app's routes.json
 */
export type PageDefinition = {
  /**
   * The name of the component exported by this frontend module.
   */
  component: string;
  /**
   * If supplied, the page will only be rendered when this feature flag is enabled.
   */
  featureFlag?: string;
  /**
   * Determines whether the component renders while the browser is connected to the internet. If false, this page will never render while online.
   */
  online?: boolean;
  /**
   * Determines whether the component renders while the browser is not connected to the internet. If false, this page will never render while offline.
   */
  offline?: boolean;
  /**
   * If supplied, the page will be rendered within the DOM element with the specified ID. Defaults to "egen-apps-container" if not supplied.
   */
  containerDomId?: string;
} & (
  | {
      /**
       * Either a string or a boolean.
       *
       * If a string value, this is used to indicate that this page should be rendered. For example, "name" will match when the current page is ${window.spaBase}/name.
       *
       * If a boolean, this either indicates that the component should always be rendered or should never be rendered.
       */
      route: string | boolean;
      /**
       * A regular expression used to match against the current route to determine whether this page should be rendered. Note that ${window.spaBase} will be removed before attempting to match, so setting this to "^name.+" will match any route that starts with ${window.spaBase}/name.
       */
      routeRegex?: never;
    }
  | {
      /**
       * Either a string or a boolean.
       *
       * If a string value, this is used to indicate that this page should be rendered. For example, "name" will match when the current page is ${window.spaBase}/name.
       *
       * If a boolean, this either indicates that the component should always be rendered or should never be rendered.
       */
      route?: never;
      /**
       * A regular expression used to match against the current route to determine whether this page should be rendered. Note that ${window.spaBase} will be removed before attempting to match, so setting this to "^name.+" will match any route that starts with ${window.spaBase}/name.
       */
      routeRegex: string;
    }
);

/**
 * @internal
 * A definition of a page after the app has been registered.
 */
export type RegisteredPageDefinition = PageDefinition & AppComponent;

/**
 * A definition of an extension as extracted from an app's routes.json
 */
export type ExtensionDefinition = {
  /**
   * The name of this extension. This is used to refer to the extension in configuration.
   */
  name: string;
  /**
   * If supplied, the slot that this extension is rendered into by default.
   */
  slot?: string;
  /**
   * If supplied, the slots that this extension is rendered into by default.
   */
  slots?: Array<string>;
  /**
   * Determines whether the component renders while the browser is connected to the internet. If false, this page will never render while online.
   */
  online?: boolean;
  /**
   * Determines whether the component renders while the browser is not connected to the internet. If false, this page will never render while offline.
   */
  offline?: boolean;
  /**
   * Determines the order in which this component renders in its default extension slot. Note that this can be overridden by configuration.
   */
  order?: number;
  /**
   * The user must have ANY of these privileges to see this extension.
   */
  privileges?: string | Array<string>;
  /**
   * The expression that determines whether the extension is displayed.
   */
  displayExpression?: string;
  /**
   * If supplied, the extension will only be rendered when this feature flag is enabled.
   */
  featureFlag?: string;
  /**
   * Meta describes any properties that are passed down to the extension when it is loaded
   */
  meta?: {
    [k: string]: unknown;
  };
  /**
   * The name of the component exported by this frontend module.
   */
  component: string;
};

/**
 * A definition of a modal as extracted from an app's routes.json
 */
export type ModalDefinition = {
  /**
   * The name of this modal. This is used to launch the modal.
   */
  name: string;
  /**
   * The name of the component exported by this frontend module.
   */
  component: string;
};

/* The possible states a workspace window can be opened in. */
export type WorkspaceWindowState = 'maximized' | 'hidden' | 'normal';

/**
 * A definition of a workspace as extracted from an app's routes.json
 */
export type WorkspaceDefinition = {
  /**
   * The name of this workspace. This is used to launch the workspace.
   */
  name: string;
  /**
   * The title of the workspace. This will be looked up as a key in the translations of the module
   * defining the workspace.
   */
  title: string;
  /**
   * The type of the workspace. Only one of each "type" of workspace is allowed to be open at a
   * time. The default is "form". If the right sidebar is in use, then the type determines which
   * right sidebar icon corresponds to the workspace.
   */
  type: string;
  canHide?: boolean;
  canMaximize?: boolean;
  /**
   * Controls the width of the workspace. The default is "narrow" and this should only be
   * changed to "wider" if the workspace itself has internal navigation, like the form editor.
   * The width "extra-wide" is for workspaces that contain their own sidebar.
   */
  width?: 'narrow' | 'wider' | 'extra-wide';
  /**
   * Launches the workspace in the preferred size, it defaults to the 'narrow' width
   */
  preferredWindowSize?: WorkspaceWindowState;

  /**
   * Workspaces can open either independently or as part of a "workspace group". A
   * "workspace group" groups related workspaces together, so that only one is visible
   * at a time. For example,
   *
   * @example
   *
   * {
   *  name: 'shopping-cart',
   *  type: 'order',
   *  groups: ['entity-workspace-group']
   * }
   *
   * This means that the 'shopping-cart' workspace can be opened independently, or only
   * in the 'entity-workspace-group'.
   * If a workspace group is already open and a new workspace is launched, and the
   * groups in the newly launched workspace do not include the currently open group’s
   * name, the entire workspace group will close, and the new workspace will launch independently.
   *
   */
  groups: Array<string>;
  /**
   * The name of the component exported by this frontend module.
   */
  component: string;
};

export interface WorkspaceGroupDefinition {
  /**
   * Name of the workspace group. This is used to launch the workspace group
   */
  name: string;
  /**
   * List of workspace names which are part of the workspace group.
   */
  members?: Array<string>;
}

export interface WorkspaceGroupDefinition2 {
  name: string;
  closeable?: boolean;
  overlay?: boolean;

  /**
   * In app-wide persistence mode, a workspace group renders its
   * action menu without a close button. This is for
   * workspace groups that are meant to be opened for the entire duration of the app
   *
   * In closable persistence mode, a workspace group renders its
   * action menu with a close button. User may explicitly close the group, along
   * with any opened windows / workspaces.
   */
  persistence?: 'app-wide' | 'closable';

  /**
   * URL pattern that defines the scope where workspaces in this group should persist.
   * - If not defined: workspaces close only when navigating to a different app
   * - If defined without capture groups: workspaces close when URL doesn't match pattern
   * - If defined with capture groups: workspaces close when captured values change
   *
   * @example "^/home/projects" - static scope for projects dashboard
   * @example "^/entity/([^/]+)/detail" - dynamic scope by entity UUID
   */
  scopePattern?: string;
}

export interface WorkspaceWindowDefinition2 {
  name: string;
  icon?: string;
  canMaximize?: boolean;
  group: string;
  order?: number;
  width?: 'narrow' | 'wider' | 'extra-wide';
}

export interface WorkspaceDefinition2 {
  name: string;
  component: string;
  window: string;
}

/**
 * A definition of a feature flag extracted from the routes.json
 */
export interface FeatureFlagDefinition {
  /** A code-friendly name for the flag, which will be used to reference it in code */
  flagName: string;
  /** A human-friendly name which will be displayed in the Implementer Tools */
  label: string;
  /** An explanation of what the flag does, which will be displayed in the Implementer Tools */
  description: string;
}

/** This interface describes the format of the routes provided by an app */
export interface EgenAppRoutes {
  /** The version of this frontend module. */
  version?: string;
  /**
   * Plage de versions du framework (`@egen-civitas/esm-framework`) avec laquelle cette app a été construite, estampillée
   * au build à partir de ses `peerDependencies`. Au démarrage, une app dont la plage n'est pas satisfaite par le framework
   * du shell est écartée (journalisée) au lieu de s'exécuter de travers. Absente = ancien format : toléré.
   */
  frameworkRange?: string;
  /**
   * Plateformes sur lesquelles cette app peut être enregistrée (`web`, `android`, `ios`).
   * Absent (ou liste vide) = toutes les plateformes. Une app non éligible n'est pas enregistrée (ni pages,
   * ni extensions, ni modals, ni workspaces) : elle est écartée, le démarrage n'échoue pas.
   */
  platforms?: Array<EgenTarget>;
  /**
   * Capacités de plateforme dont cette app ne peut pas se passer (ex. `camera`). Si l'une d'elles est
   * indisponible dans l'environnement courant, l'app n'est pas enregistrée. Absent = aucune exigence.
   */
  requiredCapabilities?: Array<CapabilityName>;
  /** A list of backend modules necessary for this frontend module and the corresponding required versions. */
  backendDependencies?: Record<string, string>;
  /** A list of backend modules that may enable optional functionality in this frontend module if available and the corresponding required versions. */
  optionalBackendDependencies?: {
    /** The name of the backend dependency and either the required version or an object describing the required version */
    [key: string]:
      | string
      | {
          /** The minimum version of this optional dependency that must be present. */
          version: string;
          /** The feature flag to enable if this backend dependency is present */
          feature?: FeatureFlagDefinition;
        };
  };
  /** An array of all pages supported by this frontend module. Pages are automatically mounted based on a route. */
  pages?: Array<PageDefinition>;
  /**  An array of all extensions supported by this frontend module. Extensions can be mounted in extension slots, either via declarations in this file or configuration. */
  extensions?: Array<ExtensionDefinition>;
  /** An array of all feature flags for any beta-stage features this module provides. */
  featureFlags?: Array<FeatureFlagDefinition>;
  /** An array of all modals supported by this frontend module. Modals can be launched by name. */
  modals?: Array<ModalDefinition>;
  /** An array of all workspaces supported by this frontend module. Workspaces can be launched by name. */
  workspaces?: Array<WorkspaceDefinition>;
  /** An array of all workspace groups supported by this frontend module. */
  workspaceGroups?: Array<WorkspaceGroupDefinition>;

  /** An array of all workspace groups (v2) supported by this frontend module. */
  workspaceGroups2?: Array<WorkspaceGroupDefinition2>;

  /** An array of all workspace windows (v2) supported by this frontend module. */
  workspaceWindows2?: Array<WorkspaceWindowDefinition2>;

  /** An array of all workspaces (v2) supported by this frontend module. */
  workspaces2?: Array<WorkspaceDefinition2>;
}

/**
 * This interfaces describes the format of the overall routes.json loaded by the app shell.
 * Basically, this is the same as the app routes, with each routes definition keyed by the app's name
 */
export type EgenRoutes = Record<string, EgenAppRoutes>;

export interface ResourceLoader<T = any> {
  (): Promise<T>;
}

/** Cible de build du SPA : navigateur, ou enveloppe native Android / iOS. */
export type EgenTarget = 'web' | 'android' | 'ios';

/**
 * Capacités ajoutées APRÈS la v1 : chaque capacité s'y déclare par fusion de déclaration, depuis
 * `@egen-civitas/esm-platform` (procédure « ajouter une capacité », tâche C6), sans modifier ce fichier :
 *
 * ```ts
 * declare module '@egen-civitas/esm-globals' {
 *   interface EgenCapabilityExtensions {
 *     maNouvelleCapacite: true;
 *   }
 * }
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type, @typescript-eslint/no-empty-interface
export interface EgenCapabilityExtensions {}

/**
 * Nom d'une capacité de plateforme : les 9 capacités de la v1 (union fermée) plus celles déclarées dans
 * {@link EgenCapabilityExtensions}. Défini ici (et non dans `esm-platform`) pour que le filtrage des apps
 * (`requiredCapabilities`, F2) ne dépende pas de `esm-platform`.
 */
export type CapabilityName =
  | 'session'
  | 'secureStorage'
  | 'openExternal'
  | 'lifecycle'
  | 'permissions'
  | 'files'
  | 'camera'
  | 'push'
  | 'biometric'
  | keyof EgenCapabilityExtensions
  | keyof EgenPlatformFeatureExtensions;

/**
 * Nom d'une « platform feature » (décision D-04) : alias de {@link CapabilityName}. « Capability » désigne, dans EGEN, le protocole du
 * SDK (`@egen-civitas/sdk`) ; une fonctionnalité de la plateforme native (caméra, notifications push…) est une « platform feature ».
 */
export type PlatformFeatureName = CapabilityName;

/**
 * Point d'extension au vocabulaire D-04 : une augmentation de cette interface ajoute des noms à {@link PlatformFeatureName}, exactement
 * comme {@link EgenCapabilityExtensions} (les deux alimentent la même union).
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type, @typescript-eslint/no-empty-interface
export interface EgenPlatformFeatureExtensions {}
