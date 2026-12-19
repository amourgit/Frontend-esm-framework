import React, { createContext, useContext, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import type { RegionsNode } from '../types.js';
import { useRegions } from './context.js';
import { RegionAnchor, RegionView } from './Region.js';

// Comme un gestionnaire de dossiers : une région est un dossier, tout ce qu'on y écrit est un sous-dossier
// (`<Region>`) ou un fichier (n'importe quelle balise ou composant). Le code PROPOSE ce rangement ; chaque nœud
// reste configurable et déplaçable dans l'interface, sans que son contenu soit remonté.

/** Rang des propositions écrites en JSX : apps, déploiement et interface passent par-dessus. */
const RANK = -10;
const COLUMN = { mode: 'flex', direction: 'column' } as const;

const Folder = createContext<{ id: string; order: number } | null>(null);

export interface RegionItemProps {
  id: string;
  /** Région proposée ; par défaut celle qui l'entoure dans le code. */
  region?: string;
  order?: number;
  label?: string;
  settings?: RegionsNode;
  children: React.ReactNode;
}

/** Un « fichier » : un contenu quelconque, gardé vivant et déplacé avec son enveloppe. */
export const RegionItem: React.FC<RegionItemProps> = ({ id, region, order, label, settings, children }) => {
  const { system, host } = useRegions();
  const folder = useContext(Folder);
  const element = {
    id,
    region: region ?? folder?.id,
    order: order ?? folder?.order,
    label: label ?? id,
    content: true,
  };
  const declaration = JSON.stringify([element, settings]);

  useLayoutEffect(() => {
    const source = `jsx:item:${id}`;
    const remove = system.propose(source, { elements: { [id]: { layout: COLUMN, ...settings } } }, RANK);
    system.setElements([element], source);
    return () => {
      remove();
      system.setElements([], source);
    };
  }, [system, declaration]);

  return createPortal(<Folder.Provider value={null}>{children}</Folder.Provider>, host(id));
};

export interface RegionProps {
  id: string;
  parent?: string;
  /** Tous les réglages de départ (disposition, taille, apparence, écrans…). */
  settings?: RegionsNode;
  /** Vue d'une région qui n'existe pas encore. */
  fallback?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Sans contenu ni réglage : affiche la région `id`. Avec : la déclare et y range son contenu. Imbriquée dans une
 * autre `<Region>`, elle en devient un sous-dossier.
 */
export const Region: React.FC<RegionProps> = ({ id, parent, settings, fallback, children }) => {
  const { system } = useRegions();
  const folder = useContext(Folder);
  const under = parent ?? folder?.id;
  const declares = !!folder || !!settings || !!parent || children != null;
  const node = declares
    ? JSON.stringify({
        layout: COLUMN,
        ...settings,
        ...(under && { parent: under }),
        ...(folder && { order: settings?.order ?? folder.order }),
      })
    : null;

  useLayoutEffect(() => {
    if (node) return system.propose(`jsx:region:${id}`, { regions: { [id]: JSON.parse(node) } }, RANK);
  }, [system, id, node]);

  // `Children.toArray` aplatit les tableaux : des enfants fixes mêlés à un `.map()` restent des enfants du dossier.
  const content = React.Children.toArray(children).map((child, index) => {
    const props = React.isValidElement<{ id?: string }>(child) ? child.props : undefined;
    const own = React.isValidElement(child) && (child.type === Region || child.type === RegionItem);
    const key = props?.id ?? `${id}.${index}`;
    return (
      <Folder.Provider key={key} value={{ id, order: (index + 1) * 10 }}>
        {own ? child : <RegionItem id={key}>{child}</RegionItem>}
      </Folder.Provider>
    );
  });

  return (
    <>
      {!folder &&
        (declares ? <RegionAnchor id={id} fallback={fallback} /> : <RegionView id={id} fallback={fallback} />)}
      {content}
    </>
  );
};
