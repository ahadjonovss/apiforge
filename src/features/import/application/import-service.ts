import { newId } from '@/core/lib/id'
import { upsertVariable } from '@/features/environments/domain/environment'
import { createRequest } from '@/features/request/application/request-factory'
import {
  ImportFailure,
  type ConflictChoice,
  type ImportPlan,
  type ImportWarning,
  type PlannedEnvironment,
} from '../domain/import-plan'
import type { ExistingEnvironment, ImportSink } from '../domain/import-sink'
import { baseUrlVariable, findBaseUrlPrompts, type BaseUrlPrompt } from './base-url-prompts'
import { parsePostmanFile } from './parse-postman-file'

const WRITE_CONCURRENCY = 25

export interface SourceFile {
  name: string
  text: string
}

export interface ImportBundle {
  collections: { fileName: string; plan: ImportPlan }[]
  environments: { fileName: string; environment: PlannedEnvironment }[]
  failures: { fileName: string; error: string }[]
}

export interface ImportOutcome {
  collectionId: string | null
  collections: { id: string; name: string; folders: number; endpoints: number }[]
  environments: { created: number; overwritten: number }
  folders: number
  endpoints: number
  warnings: ImportWarning[]
}

export interface ImportProgress {
  done: number
  total: number
}

export interface ApplyOptions {
  choices?: Record<string, ConflictChoice>
  baseUrls?: Record<number, string>
  onProgress?: (progress: ImportProgress) => void
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

export function uniqueName(name: string, taken: string[]): string {
  if (!taken.some((existing) => sameName(existing, name))) return name
  let counter = 2
  while (taken.some((existing) => sameName(existing, `${name} (${counter})`))) counter += 1
  return `${name} (${counter})`
}

export function findConflicts(
  environments: PlannedEnvironment[],
  existing: ExistingEnvironment[],
): Record<string, ExistingEnvironment> {
  const conflicts: Record<string, ExistingEnvironment> = {}
  for (const environment of environments) {
    const match = existing.find((item) => sameName(item.name, environment.name))
    if (match) conflicts[environment.id] = match
  }
  return conflicts
}

async function inChunks<T>(
  items: T[],
  run: (item: T) => Promise<void>,
  onStep: () => void,
): Promise<void> {
  for (let index = 0; index < items.length; index += WRITE_CONCURRENCY) {
    await Promise.all(
      items.slice(index, index + WRITE_CONCURRENCY).map(async (item) => {
        await run(item)
        onStep()
      }),
    )
  }
}

function withBaseUrlValue(plan: ImportPlan, value: string | undefined) {
  const variable = baseUrlVariable(plan.collection.baseUrl)
  const trimmed = value?.trim() ?? ''
  if (!variable || trimmed === '') return plan.collection.variables
  return upsertVariable(plan.collection.variables, variable, trimmed, newId)
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export function createImportService(sink: ImportSink) {
  return {
    async read(files: SourceFile[]): Promise<ImportBundle> {
      const bundle: ImportBundle = { collections: [], environments: [], failures: [] }

      for (const file of files) {
        await tick()
        try {
          const parsed = parsePostmanFile(file.text)
          if (parsed.kind === 'collection') {
            bundle.collections.push({ fileName: file.name, plan: parsed.plan })
          } else {
            bundle.environments.push({ fileName: file.name, environment: parsed.environment })
          }
        } catch (failure) {
          bundle.failures.push({
            fileName: file.name,
            error: failure instanceof ImportFailure ? failure.message : 'import.readFailed',
          })
        }
      }

      return bundle
    },

    baseUrlPrompts(bundle: ImportBundle): BaseUrlPrompt[] {
      return findBaseUrlPrompts(
        bundle.collections.map((item) => item.plan),
        bundle.environments.map((item) => item.environment),
      )
    },

    async conflicts(
      workspaceId: string,
      environments: PlannedEnvironment[],
    ): Promise<Record<string, ExistingEnvironment>> {
      if (environments.length === 0) return {}
      return findConflicts(environments, await sink.listEnvironments(workspaceId))
    },

    async apply(
      workspaceId: string,
      bundle: ImportBundle,
      options: ApplyOptions,
    ): Promise<ImportOutcome> {
      const { plans, environments } = {
        plans: bundle.collections.map((item) => item.plan),
        environments: bundle.environments.map((item) => item.environment),
      }

      const total =
        environments.length +
        plans.reduce((sum, plan) => sum + 1 + plan.folders.length + plan.endpoints.length, 0)
      let done = 0
      const step = () => {
        done += 1
        options.onProgress?.({ done, total })
      }
      options.onProgress?.({ done, total })

      const outcome: ImportOutcome = {
        collectionId: null,
        collections: [],
        environments: { created: 0, overwritten: 0 },
        folders: 0,
        endpoints: 0,
        warnings: [],
      }

      if (environments.length > 0) {
        const existing = await sink.listEnvironments(workspaceId)
        const taken = existing.map((item) => item.name)

        for (const environment of environments) {
          const match = existing.find((item) => sameName(item.name, environment.name))
          const choice = options.choices?.[environment.id] ?? 'both'

          if (match && choice === 'overwrite') {
            await sink.saveEnvironment(workspaceId, {
              id: match.id,
              name: match.name,
              variables: environment.variables,
            })
            outcome.environments.overwritten += 1
          } else {
            const name = uniqueName(environment.name, taken)
            taken.push(name)
            await sink.saveEnvironment(workspaceId, {
              id: null,
              name,
              variables: environment.variables,
            })
            outcome.environments.created += 1
          }
          outcome.warnings.push(...environment.warnings)
          step()
        }
      }

      for (const [planIndex, plan] of plans.entries()) {
        const collection = await sink.createCollection(
          workspaceId,
          plan.collection.name,
          plan.collection.description,
        )

        await sink.applySettings(workspaceId, collection.id, {
          docs: plan.collection.docs,
          baseUrl: plan.collection.baseUrl,
          headers: plan.collection.headers,
          auth: plan.collection.auth,
          variables: withBaseUrlValue(plan, options.baseUrls?.[planIndex]),
        })
        step()

        const now = Date.now()

        await inChunks(
          plan.folders,
          (folder) =>
            sink.saveFolder(workspaceId, collection.id, {
              id: folder.id,
              collectionId: collection.id,
              parentId: folder.parentId,
              name: folder.name,
              order: folder.order,
              createdAt: now,
              updatedAt: now,
            }),
          step,
        )

        await inChunks(
          plan.endpoints,
          (endpoint) =>
            sink.saveEndpoint(
              workspaceId,
              collection.id,
              createRequest({
                id: endpoint.id,
                name: endpoint.name,
                docs: endpoint.docs,
                responseDocs: endpoint.responseDocs,
                method: endpoint.method,
                url: endpoint.url,
                params: endpoint.params,
                headers: endpoint.headers,
                body: endpoint.body,
                auth: endpoint.auth,
                script: endpoint.script,
                ...(endpoint.preScript ? { preScript: endpoint.preScript } : {}),
                collectionId: collection.id,
                folderId: endpoint.folderId,
                order: endpoint.order,
              }),
            ),
          step,
        )

        outcome.collections.push({
          id: collection.id,
          name: plan.collection.name,
          folders: plan.folders.length,
          endpoints: plan.endpoints.length,
        })
        outcome.folders += plan.folders.length
        outcome.endpoints += plan.endpoints.length
        outcome.warnings.push(...plan.warnings)
      }

      outcome.collectionId = outcome.collections[0]?.id ?? null
      return outcome
    },
  }
}

export type ImportService = ReturnType<typeof createImportService>
