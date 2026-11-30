/** @module @category Extension */
import { mountRootParcel, type Parcel, type ParcelConfig } from 'single-spa';
import { getExtensionNameFromId, getExtensionRegistration } from './extensions.js';
import { checkStatus } from './helpers.js';
import { updateInternalExtensionStore } from './store.js';

export interface CancelLoading {
  (): void;
}

let parcelCount = 0;

/**
 * Rendus d'extensions en cours : de l'appel à `renderExtension` (chargement du lifecycle
 * puis montage du parcel) jusqu'à ce que le parcel soit monté ou en échec. Utilisé par le
 * shell pour savoir quand toute l'interface initiale est réellement prête.
 */
let pendingExtensionRenders = 0;
const pendingExtensionRenderListeners = new Set<() => void>();

function extensionRenderBegan() {
  pendingExtensionRenders += 1;
}

function extensionRenderSettled() {
  pendingExtensionRenders = Math.max(0, pendingExtensionRenders - 1);
  pendingExtensionRenderListeners.forEach((listener) => listener());
}

/** Nombre de rendus d'extensions actuellement en cours (chargement ou montage). */
export function getPendingExtensionRenderCount(): number {
  return pendingExtensionRenders;
}

/**
 * Appelle `listener` à chaque rendu d'extension terminé (monté ou en échec).
 * @returns La fonction de désabonnement.
 */
export function subscribePendingExtensionRenders(listener: () => void): () => void {
  pendingExtensionRenderListeners.add(listener);
  return () => {
    pendingExtensionRenderListeners.delete(listener);
  };
}

/**
 * Mounts into a DOM node (representing an extension slot)
 * a lazy-loaded component from *any* frontend module
 * that registered an extension component for this slot.
 */
export async function renderExtension(
  domElement: HTMLElement,
  extensionSlotName: string,
  extensionSlotModuleName: string,
  extensionId: string,
  renderFunction: (application: ParcelConfig) => ParcelConfig = (x) => x,
  additionalProps: Record<string, any> = {},
): Promise<Parcel | null> {
  const extensionName = getExtensionNameFromId(extensionId);
  const extensionRegistration = getExtensionRegistration(extensionId);
  let parcel: Parcel | null = null;

  if (domElement) {
    if (!extensionRegistration) {
      throw Error(`Couldn't find extension '${extensionName}' to attach to '${extensionSlotName}'`);
    }

    const { meta, moduleName, online, offline, load } = extensionRegistration;

    if (checkStatus(online, offline)) {
      updateInternalExtensionStore((state) => {
        const instance = {
          domElement,
          id: extensionId,
          slotName: extensionSlotName,
          slotModuleName: extensionSlotModuleName,
        };
        return {
          ...state,
          extensions: {
            ...state.extensions,
            [extensionName]: {
              ...state.extensions[extensionName],
              instances: [...state.extensions[extensionName].instances, instance],
            },
          },
        };
      });

      extensionRenderBegan();
      try {
        const lifecycle = await load();
        const id = parcelCount++;
        parcel = mountRootParcel(
          renderFunction({
            ...lifecycle,
            name: `${extensionSlotName}/${extensionName}-${id}`,
          }),
          {
            ...additionalProps,
            _meta: meta,
            _extensionContext: {
              extensionId,
              extensionSlotName,
              extensionSlotModuleName,
              extensionModuleName: moduleName,
            },
            domElement,
          },
        );
        // Le parcel est considéré « prêt » une fois son montage terminé (ou en échec :
        // une extension fautive ne doit pas bloquer l'écran de chargement indéfiniment).
        parcel.mountPromise.then(extensionRenderSettled, extensionRenderSettled);
      } catch (error) {
        extensionRenderSettled();
        throw error;
      }
    }
  } else {
    console.warn(`Tried to render ${extensionId} into ${extensionSlotName} but no DOM element was available.`);
  }

  return parcel;
}
