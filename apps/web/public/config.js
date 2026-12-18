// The app's configuration: where its API is, and the domain its workspaces
// are subdomains of. Replaced when the container starts (see
// apps/web/docker/entrypoint.sh), or in development by BUSYPEOPLE_API_URL
// and BUSYPEOPLE_APP_DOMAIN (see vite.config.ts).
window.__BUSYPEOPLE_CONFIG__ = {
    API_URL: 'https://api.busypeople.app',
    APP_DOMAIN: 'busypeople.app',
};
