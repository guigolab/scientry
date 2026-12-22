"use client"

import { createContext, useContext, useState, useCallback, ReactNode } from "react"
import type { ResearchModel, ModelFormMode } from "@/types"

export type ModelFormSaveCallback = (
  model: ResearchModel,
  override: boolean
) => void | Promise<void>

export interface OpenModelFormOptions {
  model?: ResearchModel
  existingModels?: ResearchModel[]
  onSave: ModelFormSaveCallback
  projectId: string
  /** When editing: true if the model already has records/protocols/images. */
  hasDataLinked?: boolean
  /** Optional record count for the override warning banner. */
  recordCount?: number
}

interface ModelFormStoreType {
  isOpen: boolean
  model: ResearchModel | undefined
  existingModels: ResearchModel[]
  formMode: ModelFormMode
  projectId: string | null
  hasDataLinked: boolean
  recordCount: number
  onSaveCallback: ModelFormSaveCallback | null
  open: (options: OpenModelFormOptions) => void
  close: () => void
  setExistingModels: (models: ResearchModel[]) => void
  toggleOverride: () => void
}

const ModelFormStoreContext = createContext<ModelFormStoreType | undefined>(undefined)

function deriveFormMode(
  model: ResearchModel | undefined,
  hasDataLinked: boolean
): ModelFormMode {
  if (!model) return "standalone-create"
  if (hasDataLinked) return "standalone-edit-controlled"
  return "standalone-edit-override"
}

export function ModelFormStoreProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [model, setModel] = useState<ResearchModel | undefined>(undefined)
  const [existingModels, setExistingModelsState] = useState<ResearchModel[]>([])
  const [formMode, setFormMode] = useState<ModelFormMode>("standalone-create")
  const [projectId, setProjectId] = useState<string | null>(null)
  const [hasDataLinked, setHasDataLinked] = useState(false)
  const [recordCount, setRecordCount] = useState(0)
  const [onSaveCallback, setOnSaveCallback] = useState<ModelFormSaveCallback | null>(null)

  const setExistingModels = useCallback((models: ResearchModel[]) => {
    setExistingModelsState(models)
  }, [])

  const open = useCallback(
    (options: OpenModelFormOptions) => {
      const linked = Boolean(options.hasDataLinked)
      setModel(options.model)
      setExistingModels(options.existingModels ?? [])
      setOnSaveCallback(() => options.onSave)
      setProjectId(options.projectId)
      setHasDataLinked(linked)
      setRecordCount(options.recordCount ?? 0)
      setFormMode(deriveFormMode(options.model, linked))
      setIsOpen(true)
    },
    [setExistingModels]
  )

  const close = useCallback(() => {
    setIsOpen(false)
    setModel(undefined)
    setOnSaveCallback(null)
    setProjectId(null)
    setHasDataLinked(false)
    setRecordCount(0)
    setFormMode("standalone-create")
  }, [])

  const toggleOverride = useCallback(() => {
    setFormMode((prev) => {
      if (prev === "standalone-edit-controlled") return "standalone-edit-override"
      if (prev === "standalone-edit-override" && hasDataLinked) {
        return "standalone-edit-controlled"
      }
      return prev
    })
  }, [hasDataLinked])

  return (
    <ModelFormStoreContext.Provider
      value={{
        isOpen,
        model,
        existingModels,
        formMode,
        projectId,
        hasDataLinked,
        recordCount,
        onSaveCallback,
        open,
        close,
        setExistingModels,
        toggleOverride,
      }}
    >
      {children}
    </ModelFormStoreContext.Provider>
  )
}

export function useModelFormStore() {
  const context = useContext(ModelFormStoreContext)
  if (context === undefined) {
    throw new Error("useModelFormStore must be used within a ModelFormStoreProvider")
  }
  return context
}
