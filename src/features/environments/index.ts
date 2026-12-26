export { EnvironmentSelector } from './presentation/environment-selector'
export { EnvironmentsSection } from './presentation/environments-section'
export {
  useEnvironmentsStore,
  useActiveEnvironment,
} from './presentation/environments-store'
export { describeScope, mergeScopes, toScope } from './application/scope'
export { upsertVariable } from './domain/environment'
export type { Environment, EnvVariable } from './domain/environment'
