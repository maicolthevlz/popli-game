/* POPLI nav: qué hace el botón Atrás del sistema en cada pantalla. Sin DOM, para poder probarlo. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  // Pantalla de destino al retroceder desde cada menú; 'home' no tiene destino porque sale de la app.
  const PARENT = { modes: 'home', training: 'modes', profile: 'home', collection: 'home', settings: 'home', results: 'home', challenge: 'modes', story: 'home', level: 'story', shop: 'home', sandbox: 'home', odyssey: 'home', duel: 'modes', chapter: 'level' };
  // Devuelve la acción para Atrás: closeOnboard, pause, resume, exitReplay, go:<pantalla> o exit.
  P.backAction = function (screen, state) {
    state = state || {};
    if (state.onboardOpen) return 'closeOnboard';
    if (screen === 'game') return 'pause';
    if (screen === 'pause') return 'resume';
    if (screen === 'replay') return 'exitReplay';
    if (PARENT[screen]) return 'go:' + PARENT[screen];
    return 'exit';
  };
})(typeof window !== 'undefined' ? window : globalThis);
