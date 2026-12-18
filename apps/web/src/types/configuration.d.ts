/* eslint-disable @typescript-eslint/naming-convention */

interface IAppConfig {
    API_URL: string;
    APP_DOMAIN: string;
}

interface Window {
    __BUSYPEOPLE_CONFIG__: IAppConfig;
}
