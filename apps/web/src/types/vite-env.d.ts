interface IAppConfig {
    API_URL: string;
    APP_DOMAIN: string;
}

// eslint-disable-next-line @typescript-eslint/naming-convention
interface Window {
    __BUSYPEOPLE_CONFIG__: IAppConfig;
}
