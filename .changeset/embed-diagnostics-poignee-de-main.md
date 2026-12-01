---
'@egen-civitas/esm-embed-host': minor
'@egen-civitas/esm-embed-client': minor
---

Plus d'échec muet de la poignée de main.

- **hôte** : un message de l'iframe dont le **nom de module** ne correspond pas à celui verrouillé côté Core, ou dont l'**origine** diffère de celle déclarée, est toujours ignoré (aucun changement de sécurité) mais est désormais signalé par un `console.warn` explicite (une fois par cause) qui nomme les deux valeurs et la correction (`yarn external:sync`, URL déclarée). Option `logger`. Les messages d'une autre fenêtre ou hors protocole restent ignorés sans bruit.
- **client** : au dépassement du délai, `connectToEgen` écrit un avertissement qui liste les causes probables (nom du module, origines du Shell, URL déclarée, hôte v2) avec le nom et les origines utilisés. Option `log`. Aucun avertissement hors iframe ni en cas de connexion réussie.
