import type { Step } from '../types.js';

/**
 * Plan du run du scénario S4 (« Montre-moi comment inscrire un vacataire, et fais-le pour Jean
 * Mbadinga ») : 6 étapes, modes `visual, visual, visual, free, visual, visual`.
 *
 * Sources dans le document d'architecture :
 *  - titres, ordre et modes : scénario S4 (§ « S4 ») et événements `plan.created` / `step.started`
 *    de l'annexe C (pour s1 et s4, le titre de l'annexe C fait foi) ;
 *  - `intent` de s1 et s4 : annexe D ;
 *  - `successCriteria` de s1 (route), s4 (relecture par connecteur) et s5 (route et message) :
 *    observations de l'annexe C (`action.executed`).
 *
 * Champs que le document NE DONNE PAS et que ce fichier complète, au plus juste (point I10 du suivi) :
 *  - `intent` de s2, s3, s5, s6 ;
 *  - `successCriteria` de s2 (formulaire visible), s3 (champ « Nom » renseigné, libellé de l'annexe D
 *    et valeur de la demande) et s6 (relecture du département, scénario S4) ;
 *  - `state` : `pending`, le plan n'ayant pas démarré.
 */
export const planS4: Step[] = [
  {
    stepId: 's1',
    title: "Ouvrir l'application des personnes",
    intent: 'Atteindre la liste des personnes',
    mode: 'visual',
    successCriteria: { observe: 'route', equals: '/personnes' },
    state: 'pending',
  },
  {
    stepId: 's2',
    title: 'Ouvrir le formulaire',
    intent: "Afficher le formulaire d'inscription d'un vacataire",
    mode: 'visual',
    successCriteria: { observe: 'elementVisible', target: { role: 'form' } },
    state: 'pending',
  },
  {
    stepId: 's3',
    title: "Remplir l'identité",
    intent: "Saisir le nom, le prénom et l'e-mail du vacataire",
    mode: 'visual',
    successCriteria: { observe: 'fieldValue', target: { label: 'Nom' }, equals: 'Mbadinga' },
    state: 'pending',
  },
  {
    stepId: 's4',
    title: 'Renseigner le département',
    intent: 'Associer le vacataire à son département',
    mode: 'free',
    successCriteria: { observe: 'recordField', field: 'department', equals: 'Mathématiques' },
    state: 'pending',
  },
  {
    stepId: 's5',
    title: 'Enregistrer',
    intent: 'Enregistrer la fiche du vacataire',
    mode: 'visual',
    successCriteria: { observe: 'route', equals: '/personnes/42' },
    state: 'pending',
  },
  {
    stepId: 's6',
    title: 'Vérifier',
    intent: "Vérifier l'enregistrement, à l'écran et par relecture du connecteur",
    mode: 'visual',
    successCriteria: { observe: 'recordField', field: 'department', equals: 'Mathématiques' },
    state: 'pending',
  },
];
