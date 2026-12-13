declare const apiEnvironment: {
  PRODUCTION_API_URL: string;
  resolveConfiguredApiUrl: (appEnvironment?: string, value?: string) => string | undefined;
};

export default apiEnvironment;
