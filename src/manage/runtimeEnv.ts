type RuntimeEnvKey =
  | 'TENCENT_SECRET_ID'
  | 'TENCENT_SECRET_KEY'
  | 'TENCENT_APP_ID'
  | 'ACCESS_TYPE'
  | 'WS_BASE_URL'
  | 'SSE_BASE_URL';

export type RuntimeEnvState = Partial<Record<RuntimeEnvKey, string>>;

const runtimeEnv: RuntimeEnvState = {};

export const setRuntimeEnv = (env: RuntimeEnvState) => {
  Object.assign(runtimeEnv, env);
};

export const clearRuntimeEnv = () => {
  (Object.keys(runtimeEnv) as RuntimeEnvKey[]).forEach((key) => {
    delete runtimeEnv[key];
  });
};

export const getRuntimeEnv = (): RuntimeEnvState => runtimeEnv;
