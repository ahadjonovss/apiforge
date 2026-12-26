import type { EnvVariable, Environment } from './environment'

export interface EnvironmentPatch {
  name?: string
  variables?: EnvVariable[]
}

export interface EnvironmentGateway {
  list(workspaceId: string): Promise<Environment[]>
  create(workspaceId: string, name: string): Promise<Environment>
  update(workspaceId: string, environmentId: string, patch: EnvironmentPatch): Promise<void>
  mergeVariables(
    workspaceId: string,
    environmentId: string,
    entries: { key: string; value: string }[],
  ): Promise<EnvVariable[]>
  remove(workspaceId: string, environmentId: string): Promise<void>
}
