import { readFileSync } from "node:fs"
import { Model, Plugin, Provider } from "@opencode/plugin"
import { baseURLFromConfig, classifyCatalog, defaultEntry, modelEntry } from "./catalog.js"

const chatProvider = Provider.ID.make("raytace")
const responsesProvider = Provider.ID.make("raytace-responses")

function configuredBaseURL() {
  for (const path of [process.env.RAYTRACE_OPENCODE_CONFIG, "/etc/opencode/opencode.json"]) {
    if (!path) continue
    try {
      const base = baseURLFromConfig(JSON.parse(readFileSync(path, "utf8")))
      if (base) return base
    } catch {
      // Try the next known config location.
    }
  }
  return null
}

function openCodeModel(providerID, item) {
  const model = {
    ...Model.Info.default(providerID, Model.ID.make(item.id)),
    name: item.name,
    modelID: Model.ID.make(item.modelID || item.id),
    family: item.family,
  }
  if (item.limit) model.limit = item.limit
  return model
}

export default Plugin.define({
  id: "raytrace-models",
  async setup(ctx) {
    try {
      const base = process.env.OPENAI_BASE_URL || process.env.RAYTRACE_BRIDGE_URL || configuredBaseURL()
      if (!base) return
      const key = process.env.OPENCODE_API_KEY || process.env.OPENAI_API_KEY
      const headers = { "user-agent": "raytrace-sandbox" }
      if (key) headers.authorization = `Bearer ${key}`
      const response = await fetch(`${base.replace(/\/$/, "")}/models`, {
        headers,
        signal: AbortSignal.timeout(3000),
      })
      if (!response.ok) return
      const payload = await response.json()
      const { chat, responses } = classifyCatalog(payload.data)
      if (!chat.length && !responses.length) return

      await ctx.provider.transform((editor) => {
        editor.models.set(chatProvider, [
          openCodeModel(chatProvider, defaultEntry("chat")),
          ...chat.map((item) => openCodeModel(chatProvider, modelEntry("chat", item))),
        ])
        editor.models.set(responsesProvider, [
          openCodeModel(responsesProvider, defaultEntry("responses")),
          ...responses.map((item) => openCodeModel(responsesProvider, modelEntry("responses", item))),
        ])
      })
    } catch {
      // Static config is the fallback; discovery must never block OpenCode.
    }
  },
})
