import { type ActivityFn, pathToActiveWhen, registerApplication, triggerAppChange } from 'single-spa';
import {
  isContributionVisible,
  noteContribution,
  registerComposition,
  registerPageHost,
  subscribeVisibility,
  type PageHost,
} from '@egen-civitas/esm-extensions';
import { getFrameworkConfig } from '@egen-civitas/esm-runtime-config';
import { registerModuleWithConfigSystem } from '@egen-civitas/esm-config';
import { setModuleAliases } from './module-aliases.js';
import {
  type WorkspaceGroupDefinition,
  type ExtensionDefinition,
  type FeatureFlagDefinition,
  type ModalDefinition,
  type EgenAppRoutes,
  type RegisteredPageDefinition,
  type RouteDefinition,
  type WorkspaceDefinition,
} from '@egen-civitas/esm-globals';
import { getFeatureFlag } from '@egen-civitas/esm-feature-flags';
import { routeRegex } from './helpers.js';
import { getAppUnavailability } from './availability.js';
import {
  tryRegisterExtension,
  tryRegisterFeatureFlag,
  tryRegisterModal,
  tryRegisterWorkspace,
  tryRegisterWorkspace2,
  tryRegisterWorkspaceGroup,
  tryRegisterWorkspaceGroups2,
  tryRegisterWorkspaceWindows2,
} from './components.js';
import { loadLifeCycles } from './load-lifecycles.js';
import { CONTENT_REGION, createContentArbiter, routeSpecificity, withPageHost } from './content-arbiter.js';
import { applyPageVisibility, createKeepAlive, type PageLifecycle } from './keep-alive.js';

// this is the global holder of all pages registered in the app
const pages: Array<RegisteredPageDefinition> = [];

/**
 * This takes a page's route definitions and returns a single-spa
 * activityFn which returns true when the page matches the current
 * route and false if it does not.
 *
 * @param route A string or regexp that matches the location when the
 * page should be displayed, a boolean constant, or an array of such
 * strings, regexps, and booleans
 * @returns An activityFn suitable to use for a single-spa application
 */
function getActivityFn(route: RouteDefinition | Array<RouteDefinition>): ActivityFn {
  if (Array.isArray(route)) {
    const activators = route.map(getActivityFn);
    return (location) => activators.some((activator) => activator(location));
  } else if (typeof route === 'string') {
    // Base relue à chaque navigation : la dimension active s'y ajoute APRÈS l'enregistrement des apps.
    return (url) => pathToActiveWhen(window.getEgenSpaBase() + route)(url);
  } else if (route instanceof RegExp) {
    return (location) => routeRegex(route, location);
  } else {
    return () => route;
  }
}

/**
 * For pages, we also add support for rendered them based on online and offline mode as well as
 * any feature flags.
 *
 * By default, we assume that all pages should be rendered when online, but only rendered
 * offline if specifically configured to do so.
 *
 * @param activityFn A standard single-spa activityFn such as that returned by {@link getActivityFn()}
 * @param pageDefinition The RegisteredPageDefinition object for this page
 * @returns An activityFn suitable to use for a single-spa application
 */
function wrapPageActivityFn(
  activityFn: ActivityFn,
  { online, offline, featureFlag }: RegisteredPageDefinition,
): ActivityFn {
  if (getFrameworkConfig().offline.enabled) {
    return (location) => {
      // basically, if the page should only work online and we're offline or if the
      // page should only work offline and we're online, defaulting to always rendering
      // the page
      if (!((navigator.onLine && (online ?? true)) || (!navigator.onLine && (offline ?? false)))) {
        return false;
      }

      if (featureFlag) {
        if (!getFeatureFlag(featureFlag)) {
          return false;
        }
      }

      return activityFn(location);
    };
  } else {
    return activityFn;
  }
}

/**
 * This is the main entry-point for registering an app with the app shell.
 * Each app has a name and should have a `routes.json` file that defines it's
 * associated routes.
 *
 * @param appName The name of the application, e.g. `@egen-civitas/esm-my-app`
 * @param routes A Javascript object that corresponds to the app's  routes.json`
 * definition.
 * @param aliases Autres noms de module de l'app (clé `aliases` de l'import map : alias -> nom du paquet). Chacun est
 * enregistré dans le système de configuration comme `appName` : sans cela, la lecture des surcharges de traduction
 * sous l'alias attend indéfiniment et les composants qui suspendent sur les traductions ne s'affichent pas.
 */
export function registerApp(appName: string, routes: EgenAppRoutes, aliases: ReadonlyArray<string> = []) {
  if (appName && routes && typeof routes === 'object') {
    // Point de filtrage UNIQUE : une app non éligible (plateforme / capacité) est écartée avant tout enregistrement.
    const unavailability = getAppUnavailability(routes);
    if (unavailability) {
      console.warn(`[egen] L'application ${appName} n'est pas enregistrée dans cet environnement.`, {
        app: appName,
        ...unavailability,
      });
      return;
    }

    registerModuleWithConfigSystem(appName);
    for (const alias of setModuleAliases(appName, aliases)) {
      registerModuleWithConfigSystem(alias);
    }

    const availableExtensions: Array<ExtensionDefinition> = routes.extensions ?? [];
    const availableModals: Array<ModalDefinition> = routes.modals ?? [];
    const availableWorkspaces: Array<WorkspaceDefinition> = routes.workspaces ?? [];
    const availableWorkspaceGroups: Array<WorkspaceGroupDefinition> = routes.workspaceGroups ?? [];
    const availableFeatureFlags: Array<FeatureFlagDefinition> = routes.featureFlags ?? [];
    const availableWorkspaceGroups2 = routes.workspaceGroups2 ?? [];
    const availableWorkspaceWindows2 = routes.workspaceWindows2 ?? [];
    const availableWorkspaces2 = routes.workspaces2 ?? [];

    // Inventaire : toute contribution de l'app est connue dès l'enregistrement, même si elle est masquée.
    routes.pages?.forEach((p) => {
      if (p && typeof p === 'object' && p.component) {
        noteContribution({ kind: 'page', name: p.component, moduleName: appName, meta: p.meta });
      }
    });
    availableExtensions.forEach((e) =>
      noteContribution({ kind: 'extension', name: e.name, moduleName: appName, slotName: e.slot, meta: e.meta }),
    );
    availableModals.forEach((m) =>
      noteContribution({ kind: 'modal', name: m.name, moduleName: appName, meta: m.meta }),
    );

    routes.pages?.forEach((p) => {
      if (
        p &&
        typeof p === 'object' &&
        Object.hasOwn(p, 'component') &&
        (Object.hasOwn(p, 'route') || Object.hasOwn(p, 'routeRegex') || Object.hasOwn(p, 'routes'))
      ) {
        pages.push({
          ...p,
          appName,
        });
      } else {
        console.warn(
          `A page for ${appName} could not be registered as it does not appear to have the required properties`,
          p,
        );
      }
    });

    // Sous-arborescence de composition de l'app : proposée telle quelle, le moteur de régions la nettoie.
    if (routes.regions && typeof routes.regions === 'object') registerComposition(appName, routes.regions, typeof routes.regionsRank === 'number' ? routes.regionsRank : 0);

    availableExtensions.forEach((ext) => {
      if (ext && typeof ext === 'object' && Object.hasOwn(ext, 'name') && Object.hasOwn(ext, 'component')) {
        tryRegisterExtension(appName, ext);
      } else {
        console.warn(
          `An extension for ${appName} could not be registered as it does not appear to have the required properties`,
          ext,
        );
      }
    });

    availableModals.forEach((modal) => {
      if (modal && typeof modal === 'object' && Object.hasOwn(modal, 'name') && Object.hasOwn(modal, 'component')) {
        tryRegisterModal(appName, modal);
      } else {
        console.warn(
          `A modal for ${appName} could not be registered as it does not appear to have the required properties`,
          modal,
        );
      }
    });

    availableWorkspaces.forEach((workspace) => {
      if (
        workspace &&
        typeof workspace === 'object' &&
        Object.hasOwn(workspace, 'name') &&
        Object.hasOwn(workspace, 'component')
      ) {
        tryRegisterWorkspace(appName, workspace);
      } else {
        console.warn(
          `A workspace for ${appName} could not be registered as it does not appear to have the required properties`,
          workspace,
        );
      }
    });

    availableWorkspaceGroups.forEach((workspaceGroup) => {
      if (workspaceGroup && typeof workspaceGroup === 'object' && Object.hasOwn(workspaceGroup, 'name')) {
        tryRegisterWorkspaceGroup(appName, workspaceGroup);
      } else {
        console.warn(
          `A workspace group for ${appName} could not be registered as it does not appear to have the required properties`,
          workspaceGroup,
        );
      }
    });
    tryRegisterWorkspaceGroups2(appName, availableWorkspaceGroups2);
    tryRegisterWorkspaceWindows2(appName, availableWorkspaceWindows2);
    tryRegisterWorkspace2(appName, availableWorkspaces2);

    availableFeatureFlags.forEach((featureFlag) => {
      if (featureFlag && typeof featureFlag === 'object' && Object.hasOwn(featureFlag, 'flagName')) {
        tryRegisterFeatureFlag(appName, featureFlag);
      } else {
        console.warn(
          `A feature flag for ${appName} could not be registered as it does not appear to have the required properties`,
          featureFlag,
        );
      }
    });
  }
}

/**
 * This is called by the app shell once all route entries have been processed.
 * This registers the pages with the application, and creates the root div
 * for each page in the DOM element specified by the page's containerDomId.
 */
let followingVisibility = false;

export function finishRegisteringAllApps() {
  if (!followingVisibility) {
    followingVisibility = true;
    // Un changement de contexte remonte / démonte les pages sans navigation de l'utilisateur.
    subscribeVisibility(() => {
      void triggerAppChange();
    });
  }

  pages.sort((a, b) => {
    return a.appName.localeCompare(b.appName, 'en');
  });

  // Create a div for each page, unless the DOM already contains the div with
  // the expected id for the page to be mounted on. See:
  // https://single-spa.js.org/docs/configuration/#two-registered-applications-simultaneously
  // The div is put inside the DOM element specified by the page's containerDomId.
  // If we don't do this, Single-SPA 5 will create the DOM element only once
  // the page becomes active, at the end of <body>.
  const appIndices = new Map<string, number>();
  const prepared: Array<() => void> = [];
  for (let page of pages) {
    const index = (appIndices.get(page.appName) ?? -1) + 1;
    appIndices.set(page.appName, index);

    const name = `${page.appName}-page-${index}`;
    const containerDomId = page.containerDomId ?? 'egen-apps-container';
    const service = page.region === false;
    const placement = pageRegion(page);
    const containerDiv = service
      ? serviceHostHolder()
      : placement
        ? pageHostHolder()
        : document.getElementById(containerDomId);

    if (!containerDiv) {
      // Une page mal placée ne doit pas empêcher les autres de s'enregistrer.
      console.error(
        `${page.appName} ${page.component} cannot be mounted to \"${containerDomId}\"; DOM element does not exist. Declare a \`region\` in routes.json.`,
      );
      continue;
    }
    const div = document.createElement('div');
    div.id = `single-spa-application:${name}`;
    containerDiv.appendChild(div);

    let host: PageHostHandle | undefined;
    if (placement) {
      // Le nœud n'entre dans l'arbre de régions que pendant que la page est montée.
      const id = `page:${name}`;
      registerComposition(id, { elements: { [id]: placement } });
      host = pageHostHandle(div, { id, node: div, app: page.appName, label: page.component });
    }
    const content = placement?.parent === CONTENT_REGION;
    const prepare = preparePage(name, page, content, host);
    if (prepare) prepared.push(prepare);
  }
  // Deux temps : l'arbitre connaît TOUTES les pages de contenu avant que la première ne soit activée.
  prepared.forEach((register) => register());
}

interface PageHostHandle {
  attach: () => void;
  release: () => void;
}

/** Entrée et sortie d'un nœud de page dans l'arbre : sorti, il retourne en réserve (vide, hors des régions). */
function pageHostHandle(div: HTMLElement, host: PageHost): PageHostHandle {
  let unregister: (() => void) | undefined;
  return {
    attach: () => {
      unregister ??= registerPageHost(host);
    },
    release: () => {
      pageHostHolder().appendChild(div);
      unregister?.();
      unregister = undefined;
    },
  };
}

/**
 * This function converts each page definition into a single-spa application
 * if that's possible. After this point, pages are rendered using single-spa's
 * routing logic.
 *
 * @param appName The name of the app containing this page
 * @param page An object that describes the page, derived from `routes.json`
 */
function preparePage(
  appName: string,
  page: RegisteredPageDefinition,
  content: boolean,
  host?: PageHostHandle,
): (() => void) | undefined {
  const route =
    typeof page.route !== 'undefined'
      ? page.route
      : typeof page.routeRegex !== 'undefined'
        ? new RegExp(page.routeRegex)
        : false;

  if (route === false) {
    console.warn(
      `A registered page definition is missing a route and thus cannot be registered.
To fix this, ensure that you define the "route" (or alternatively the "routeRegex") field inside the extension definition.`,
      appName,
    );
    return;
  }

  if (!page.component) {
    console.warn(
      `A registered page definition is missing a component and thus cannot be registered.
To fix this, ensure that you define the "component" field inside the page definition.`,
      appName,
    );
    return;
  }

  const matches = wrapPageActivityFn(getActivityFn(route), page);
  let lifecycle: PageLifecycle = page.lifecycle ?? 'route';
  if (content && lifecycle !== 'route') {
    console.warn(`[egen] ${appName} : \`lifecycle: "${lifecycle}"\` ignoré dans ${CONTENT_REGION} (une seule page montée).`);
    lifecycle = 'route';
  }
  const visible = () => isContributionVisible({ kind: 'page', name: page.component, moduleName: page.appName, meta: page.meta });
  // Le pipeline de visibilité prime : une page refusée n'est pas montée, même si son adresse correspond.
  if (content) {
    contentArbiter.add({
      name: appName,
      specificity: routeSpecificity(page.route),
      fallback: page.fallback,
      matches: (url) => !!matches(url) && visible(),
    });
  }
  const activityFn: ActivityFn = content
    ? (url) => contentArbiter.isActive(appName, url)
    : lifecycle === 'route'
      ? (url) => matches(url) && visible()
      : (url) => {
          const active = keepAlive.isActive(appName, matches(url) && visible(), lifecycle, page.maxKept);
          // Le plafond a démonté d'autres pages : on le rend effectif au prochain tour.
          if (keepAlive.takeEvicted().length) queueMicrotask(() => void triggerAppChange());
          return active;
        };
  if (lifecycle !== 'route') followPageVisibility(appName);
  const loader = async () => {
    const lifecycles = await loadLifeCycles(page.appName, page.component);
    return host ? withPageHost(lifecycles, host.attach, host.release) : lifecycles;
  };
  return () => registerApplication(appName, loader, activityFn);
}

const keepAlive = createKeepAlive();
const contentArbiter = createContentArbiter();
let services: HTMLElement | null = null;

/** Pages de service (`"region": false`) : montées hors de l'arbre de régions, leurs surcouches restent visibles. */
function serviceHostHolder(): HTMLElement {
  if (!services || !services.isConnected) {
    services = document.createElement('div');
    services.id = 'egen-service-hosts';
    services.style.display = 'contents';
    document.body.appendChild(services);
  }
  return services;
}

let holder: HTMLElement | null = null;

/** Réserve cachée des nœuds de pages en attente d'une région (ils doivent exister dans le document pour être montés). */
function pageHostHolder(): HTMLElement {
  if (!holder || !holder.isConnected) {
    holder = document.createElement('div');
    holder.id = 'egen-page-hosts';
    holder.style.display = 'none';
    document.body.appendChild(holder);
  }
  return holder;
}

/**
 * Anciens conteneurs d'`index.ejs` → région de l'ossature. Une page qui ne déclare pas de `region` mais vise l'un d'eux
 * (ou le conteneur par défaut) est placée dans la région correspondante, tant qu'aucun élément du DOM n'a cet
 * identifiant : les apps non migrées continuent de s'afficher.
 */
export const LEGACY_CONTAINER_REGIONS: Readonly<Record<string, string>> = {
  'egen-apps-container': 'page.principal',
  'egen-scroll-region': 'page.principal',
  'egen-top-nav-app-container': 'page.haut',
  'egen-footer-app-container': 'page.pied',
  'egen-page-background-container': 'page.fond.page',
  'egen-rail-left-container': 'page.rail-gauche',
  'egen-rail-right-container': 'page.rail-droite',
  'egen-zone-left-container': 'page.zone-gauche',
  'egen-zone-right-container': 'page.zone-droite',
  'egen-zone-bottom-container': 'page.zone-bas',
};

const warnedContainers = new Set<string>();

export function pageRegion(page: RegisteredPageDefinition): Record<string, unknown> | null {
  if (page.region === false) return null;
  if (typeof page.region === 'string') return page.region ? { parent: page.region } : null;
  if (page.region && typeof page.region === 'object') return page.region;
  const containerId = page.containerDomId ?? 'egen-apps-container';
  const region = LEGACY_CONTAINER_REGIONS[containerId];
  if (!region || document.getElementById(containerId)) return null;
  if (page.containerDomId && !warnedContainers.has(containerId)) {
    warnedContainers.add(containerId);
    console.warn(
      `[egen] \`containerDomId: "${containerId}"\` est déprécié : déclarez \`"region": "${region}"\` dans routes.json.`,
    );
  }
  return { parent: region };
}

/** Masque la page gardée montée quand sa route n'est plus celle de l'écran ; la réaffiche à son retour. */
function followPageVisibility(appName: string) {
  const update = () => {
    const node = document.getElementById(`single-spa-application:${appName}`);
    if (node) applyPageVisibility(node, keepAlive.isShown(appName));
  };
  window.addEventListener('single-spa:routing-event', update);
}
