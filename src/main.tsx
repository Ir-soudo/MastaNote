import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Page privée des abonnés : chargée à la demande, uniquement à l'adresse « /?admin=1 ».
// La protection est faite par le serveur (identité Firebase vérifiée + liste ADMIN_UIDS), pas par cette adresse.
const AdminPage = lazy(() => import('./AdminPage.tsx'));
const estPageAdmin = new URLSearchParams(window.location.search).get('admin') === '1';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {estPageAdmin ? (
      <Suspense fallback={null}>
        <AdminPage />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>
);

const updateSW = registerSW({
  onNeedRefresh() {
    // La mise à jour en attente est aussi mémorisée : l'écran la retrouve même s'il se met à l'écoute après l'événement.
    const miseAJour = { activateUpdate: () => updateSW(true) };
    (window as any).__mastanoteMiseAJour = miseAJour;
    window.dispatchEvent(new CustomEvent('mastanote-update-available', { detail: miseAJour }));
  },
  onRegisteredSW(_adresse, registration) {
    // Cherche une nouvelle version toute seule : toutes les 30 minutes, au retour sur l'application et au retour du réseau.
    if (!registration) return;
    const chercher = () => {
      registration.update().catch(() => {});
    };
    setInterval(chercher, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') chercher();
    });
    window.addEventListener('online', chercher);
  },
  onOfflineReady() {
    console.log('MastaNote AI+ est prête pour une utilisation hors-ligne.');
  }
});

// Firebase sera initialisé ici une fois la configuration confirmée.